import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  dbCreateUser,
  dbFindUserByEmail,
  dbFindUserById,
  dbListTransactions,
  isPostgresConfigured,
} from '@/lib/db';
import {
  checkRateLimit,
  getClearSessionCookieConfig,
  getSessionCookieConfig,
  getSessionFromRequest,
  hashPassword,
  signSessionToken,
  verifyPassword,
} from '@/lib/security';

export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  const dbMode = isPostgresConfigured() ? 'neon-postgres' : 'local-ready';

  if (!session) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      transactions: [],
      database: dbMode,
      billingProviders: {
        paystackLive: Boolean(process.env.PAYSTACK_SECRET_KEY),
        stripeLive: Boolean(process.env.STRIPE_SECRET_KEY),
      },
    });
  }

  const user = await dbFindUserById(session.uid);
  const transactions = user ? await dbListTransactions(user.id) : [];

  return NextResponse.json({
    authenticated: true,
    user: user
      ? {
          id: user.id,
          email: user.email,
          name: user.name,
          plan: user.plan,
          subscriptionStatus: user.subscriptionStatus,
          billingProvider: user.billingProvider,
        }
      : {
          id: session.uid,
          email: session.email,
          name: session.name,
          plan: 'free',
          subscriptionStatus: 'inactive',
          billingProvider: null,
        },
    transactions,
    database: dbMode,
    billingProviders: {
      paystackLive: Boolean(process.env.PAYSTACK_SECRET_KEY),
      stripeLive: Boolean(process.env.STRIPE_SECRET_KEY),
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'local';
    if (!checkRateLimit(`auth:${ip}`, 25, 60_000)) {
      return NextResponse.json(
        { ok: false, error: 'Too many requests. Please wait a moment and try again.' },
        { status: 429 }
      );
    }

    const body = await req.json();
    const action = String(body?.action || '');

    if (action === 'logout') {
      const res = NextResponse.json({ ok: true });
      res.cookies.set(getClearSessionCookieConfig());
      return res;
    }

    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    const name = String(body?.name || '').trim();

    if (!email || !email.includes('@') || password.length < 6) {
      return NextResponse.json(
        { ok: false, error: 'Enter a valid email and a password of at least 6 characters.' },
        { status: 400 }
      );
    }

    if (action === 'register') {
      const existing = await dbFindUserByEmail(email);
      if (existing) {
        return NextResponse.json(
          { ok: false, error: 'An account with this email already exists. Try signing in.' },
          { status: 409 }
        );
      }

      const user = await dbCreateUser({
        id: `usr_${crypto.randomBytes(8).toString('hex')}`,
        email,
        name: name || email.split('@')[0],
        passwordHash: hashPassword(password),
        plan: 'free',
        subscriptionStatus: 'inactive',
        billingProvider: null,
        createdAt: new Date().toISOString(),
      });

      const token = signSessionToken({ uid: user.id, email: user.email, name: user.name });
      const res = NextResponse.json({
        ok: true,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          plan: user.plan,
          subscriptionStatus: user.subscriptionStatus,
        },
      });
      res.cookies.set(getSessionCookieConfig(token));
      return res;
    }

    if (action === 'login') {
      const user = await dbFindUserByEmail(email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return NextResponse.json(
          { ok: false, error: 'Incorrect email or password.' },
          { status: 401 }
        );
      }

      const token = signSessionToken({ uid: user.id, email: user.email, name: user.name });
      const res = NextResponse.json({
        ok: true,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          plan: user.plan,
          subscriptionStatus: user.subscriptionStatus,
          billingProvider: user.billingProvider,
        },
      });
      res.cookies.set(getSessionCookieConfig(token));
      return res;
    }

    return NextResponse.json({ ok: false, error: 'Unsupported auth action.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Authentication failed.' },
      { status: 500 }
    );
  }
}
