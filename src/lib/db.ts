import { neon } from '@neondatabase/serverless';

/**
 * Lazy Neon PostgreSQL client (build-time safe: never throws if DATABASE_URL is not yet provisioned).
 * Automatically initializes core tables on first connection when DATABASE_URL is attached.
 */
type SqlClient = ReturnType<typeof neon>;

let _sql: SqlClient | null = null;
let _schemaReady = false;

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
}

export function getSql(): SqlClient | null {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) return null;
  if (!_sql) {
    _sql = neon(url);
  }
  return _sql;
}

export async function ensureSchema(): Promise<boolean> {
  const sql = getSql();
  if (!sql) return false;
  if (_schemaReady) return true;

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      plan TEXT NOT NULL DEFAULT 'free',
      subscription_status TEXT NOT NULL DEFAULT 'inactive',
      billing_provider TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      occurred_at TIMESTAMPTZ NOT NULL,
      date_key TEXT NOT NULL,
      chapter TEXT,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      encrypted_transcript TEXT NOT NULL,
      category TEXT NOT NULL,
      source TEXT NOT NULL,
      sentiment TEXT NOT NULL DEFAULT 'neutral',
      importance SMALLINT NOT NULL DEFAULT 2,
      duration_sec INTEGER NOT NULL DEFAULT 60,
      speakers JSONB NOT NULL DEFAULT '[]'::jsonb,
      tags JSONB NOT NULL DEFAULT '[]'::jsonb,
      synced_to JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS tracking_events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      source_app TEXT NOT NULL DEFAULT 'recall',
      duration_sec INTEGER NOT NULL DEFAULT 0,
      payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      reference TEXT UNIQUE NOT NULL,
      amount_minor INTEGER NOT NULL,
      currency TEXT NOT NULL,
      plan TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  _schemaReady = true;
  return true;
}

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  plan: 'free' | 'pro';
  subscriptionStatus: 'inactive' | 'active' | 'trialing';
  billingProvider: string | null;
  createdAt: string;
}

export interface StoredTransaction {
  id: string;
  userId: string;
  provider: 'paystack' | 'stripe' | 'sandbox';
  reference: string;
  amountMinor: number;
  currency: string;
  plan: string;
  status: 'pending' | 'succeeded' | 'failed';
  createdAt: string;
}

export interface StoredTrackingEvent {
  id: string;
  userId: string;
  eventType: string;
  sourceApp: string;
  durationSec: number;
  payload: Record<string, unknown>;
  createdAt: string;
}

const globalFallback = globalThis as unknown as {
  __recallUsers?: Map<string, StoredUser>;
  __recallTransactions?: StoredTransaction[];
  __recallTracking?: StoredTrackingEvent[];
};

function getMemUsers() {
  if (!globalFallback.__recallUsers) globalFallback.__recallUsers = new Map();
  return globalFallback.__recallUsers;
}

function getMemTx() {
  if (!globalFallback.__recallTransactions) globalFallback.__recallTransactions = [];
  return globalFallback.__recallTransactions;
}

function getMemTracking() {
  if (!globalFallback.__recallTracking) globalFallback.__recallTracking = [];
  return globalFallback.__recallTracking;
}

export async function dbFindUserByEmail(email: string): Promise<StoredUser | null> {
  const normalized = email.trim().toLowerCase();
  const sql = getSql();
  if (sql) {
    await ensureSchema();
    const rows = (await sql`
      SELECT id, email, name, password_hash, plan, subscription_status, billing_provider, created_at
      FROM users WHERE email = ${normalized} LIMIT 1
    `) as Array<Record<string, unknown>>;
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      id: String(r.id),
      email: String(r.email),
      name: String(r.name),
      passwordHash: String(r.password_hash),
      plan: (r.plan === 'pro' ? 'pro' : 'free'),
      subscriptionStatus: (r.subscription_status as StoredUser['subscriptionStatus']) || 'inactive',
      billingProvider: r.billing_provider ? String(r.billing_provider) : null,
      createdAt: String(r.created_at),
    };
  }
  for (const u of getMemUsers().values()) {
    if (u.email === normalized) return u;
  }
  return null;
}

export async function dbFindUserById(id: string): Promise<StoredUser | null> {
  const sql = getSql();
  if (sql) {
    await ensureSchema();
    const rows = (await sql`
      SELECT id, email, name, password_hash, plan, subscription_status, billing_provider, created_at
      FROM users WHERE id = ${id} LIMIT 1
    `) as Array<Record<string, unknown>>;
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      id: String(r.id),
      email: String(r.email),
      name: String(r.name),
      passwordHash: String(r.password_hash),
      plan: (r.plan === 'pro' ? 'pro' : 'free'),
      subscriptionStatus: (r.subscription_status as StoredUser['subscriptionStatus']) || 'inactive',
      billingProvider: r.billing_provider ? String(r.billing_provider) : null,
      createdAt: String(r.created_at),
    };
  }
  return getMemUsers().get(id) ?? null;
}

export async function dbCreateUser(user: StoredUser): Promise<StoredUser> {
  const sql = getSql();
  if (sql) {
    await ensureSchema();
    await sql`
      INSERT INTO users (id, email, name, password_hash, plan, subscription_status, billing_provider)
      VALUES (${user.id}, ${user.email}, ${user.name}, ${user.passwordHash}, ${user.plan}, ${user.subscriptionStatus}, ${user.billingProvider})
    `;
    return user;
  }
  getMemUsers().set(user.id, user);
  return user;
}

export async function dbUpgradeUserPlan(
  userId: string,
  plan: 'free' | 'pro',
  provider: string
): Promise<void> {
  const sql = getSql();
  if (sql) {
    await ensureSchema();
    await sql`
      UPDATE users
      SET plan = ${plan}, subscription_status = ${plan === 'pro' ? 'active' : 'inactive'},
          billing_provider = ${provider}, updated_at = NOW()
      WHERE id = ${userId}
    `;
    return;
  }
  const existing = getMemUsers().get(userId);
  if (existing) {
    existing.plan = plan;
    existing.subscriptionStatus = plan === 'pro' ? 'active' : 'inactive';
    existing.billingProvider = provider;
  }
}

export async function dbRecordTransaction(tx: StoredTransaction): Promise<void> {
  const sql = getSql();
  if (sql) {
    await ensureSchema();
    await sql`
      INSERT INTO payment_transactions (id, user_id, provider, reference, amount_minor, currency, plan, status)
      VALUES (${tx.id}, ${tx.userId}, ${tx.provider}, ${tx.reference}, ${tx.amountMinor}, ${tx.currency}, ${tx.plan}, ${tx.status})
      ON CONFLICT (reference) DO UPDATE SET status = ${tx.status}
    `;
    return;
  }
  const list = getMemTx();
  const idx = list.findIndex((t) => t.reference === tx.reference);
  if (idx >= 0) list[idx] = tx;
  else list.unshift(tx);
}

export async function dbListTransactions(userId: string): Promise<StoredTransaction[]> {
  const sql = getSql();
  if (sql) {
    await ensureSchema();
    const rows = (await sql`
      SELECT id, user_id, provider, reference, amount_minor, currency, plan, status, created_at
      FROM payment_transactions WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 20
    `) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      provider: r.provider as StoredTransaction['provider'],
      reference: String(r.reference),
      amountMinor: Number(r.amount_minor),
      currency: String(r.currency),
      plan: String(r.plan),
      status: r.status as StoredTransaction['status'],
      createdAt: String(r.created_at),
    }));
  }
  return getMemTx().filter((t) => t.userId === userId);
}

export async function dbRecordTrackingEvent(ev: StoredTrackingEvent): Promise<void> {
  const sql = getSql();
  if (sql) {
    await ensureSchema();
    await sql`
      INSERT INTO tracking_events (id, user_id, event_type, source_app, duration_sec, payload)
      VALUES (${ev.id}, ${ev.userId}, ${ev.eventType}, ${ev.sourceApp}, ${ev.durationSec}, ${JSON.stringify(ev.payload)}::jsonb)
    `;
    return;
  }
  getMemTracking().unshift(ev);
}

export async function dbGetTrackingSummary(userId?: string) {
  const sql = getSql();
  if (sql) {
    await ensureSchema();
    const rows = (await sql`
      SELECT COUNT(*)::int AS total_events, COALESCE(SUM(duration_sec), 0)::int AS total_duration
      FROM tracking_events
      ${userId ? sql`WHERE user_id = ${userId}` : sql``}
    `) as Array<Record<string, unknown>>;
    return {
      backend: 'neon-postgres' as const,
      totalEvents: Number(rows[0]?.total_events ?? 0),
      totalDurationSec: Number(rows[0]?.total_duration ?? 0),
    };
  }
  const list = userId ? getMemTracking().filter((e) => e.userId === userId) : getMemTracking();
  return {
    backend: 'local-edge-fallback' as const,
    totalEvents: list.length,
    totalDurationSec: list.reduce((a, b) => a + b.durationSec, 0),
  };
}
