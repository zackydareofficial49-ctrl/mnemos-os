-- Recall Personal Intelligence Database Schema (PostgreSQL / Neon Serverless)
-- Optimized for fast chronological reads, GIN tag/entity filtering, graph edge traversal,
-- user activity tracking, external app pipelines, and subscription billing.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  subscription_status TEXT NOT NULL DEFAULT 'inactive',
  billing_provider TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
);

CREATE INDEX IF NOT EXISTS idx_memories_user_occurred ON memories (user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_memories_user_category ON memories (user_id, category);
CREATE INDEX IF NOT EXISTS idx_memories_tags_gin ON memories USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_memories_speakers_gin ON memories USING GIN (speakers);

CREATE TABLE IF NOT EXISTS commitments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  person TEXT,
  due_label TEXT,
  due_date TEXT,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_commitments_user_open ON commitments (user_id, completed, created_at DESC);

CREATE TABLE IF NOT EXISTS knowledge_edges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  relation TEXT NOT NULL,
  date_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_edges_user_source ON knowledge_edges (user_id, source_id);
CREATE INDEX IF NOT EXISTS idx_edges_user_target ON knowledge_edges (user_id, target_id);

CREATE TABLE IF NOT EXISTS tracking_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  source_app TEXT NOT NULL DEFAULT 'recall',
  duration_sec INTEGER NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tracking_user_time ON tracking_events (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS connected_apps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  label TEXT NOT NULL,
  webhook_url TEXT,
  api_key_hash TEXT,
  scopes JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'connected',
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('paystack', 'stripe', 'sandbox')),
  reference TEXT UNIQUE NOT NULL,
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  plan TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
