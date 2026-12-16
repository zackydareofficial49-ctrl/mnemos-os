'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  FolderSync,
  KeyRound,
  Lock,
  LogOut,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import {
  buildObsidianDeepLink,
  downloadCommitmentsIcs,
  downloadObsidianVaultZip,
  formatForGoogleKeep,
  generateObsidianDailyNote,
  parseGoogleKeepTakeoutJson,
  syncDirectlyToObsidianFolder,
  triggerBlobDownload,
} from '@/lib/connectors';
import { exportEncryptedVaultBlob, VaultMeta } from '@/lib/vault';
import {
  CommitmentItem,
  ConnectorState,
  MemoryEntry,
  PrivacySettings,
  VaultState,
} from '@/types/memory';

export interface AccountInfo {
  id: string;
  email: string;
  name: string;
  plan: 'free' | 'pro';
  subscriptionStatus: string;
  billingProvider?: string | null;
}

interface TransactionItem {
  id: string;
  provider: string;
  reference: string;
  amountMinor: number;
  currency: string;
  plan: string;
  status: string;
  createdAt: string;
}

interface AppsAndBillingViewProps {
  vault: VaultState;
  meta: VaultMeta | null;
  account: AccountInfo | null;
  initialTab?: 'apps' | 'pro' | 'security' | 'advanced';
  onAccountChanged: (user: AccountInfo | null) => void;
  onUpdateConnectors: (updater: (prev: ConnectorState) => ConnectorState) => void;
  onUpdatePrivacy: (updater: (prev: PrivacySettings) => PrivacySettings) => void;
  onImportNotes: (entries: {
    memories: MemoryEntry[];
    commitments: CommitmentItem[];
    sourceLabel: string;
  }) => void;
  onEnablePassphrase: (passphrase: string) => Promise<void>;
  onLockVaultNow: () => void;
  onResetVault: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function AppsAndBillingView({
  vault,
  meta,
  account,
  initialTab = 'apps',
  onAccountChanged,
  onUpdateConnectors,
  onUpdatePrivacy,
  onImportNotes,
  onEnablePassphrase,
  onLockVaultNow,
  onResetVault,
  onNotify,
}: AppsAndBillingViewProps) {
  const [tab, setTab] = useState<'apps' | 'pro' | 'security' | 'advanced'>(initialTab);
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual'>('monthly');
  const [currency, setCurrency] = useState<'USD' | 'NGN'>('USD');
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  // Auth form state
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Security & Backend status
  const [newPasscode, setNewPasscode] = useState('');
  const [dbMode, setDbMode] = useState<'neon-postgres' | 'local-ready'>('local-ready');
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [billingLive, setBillingLive] = useState({ paystackLive: false, stripeLive: false });

  // Advanced MCP tester
  const [mcpTool, setMcpTool] = useState('get_daily_recap');
  const [mcpOutput, setMcpOutput] = useState('');
  const [mcpRunning, setMcpRunning] = useState(false);

  const keepInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetch('/api/auth')
      .then((r) => r.json())
      .then((d) => {
        if (d?.database) setDbMode(d.database);
        if (Array.isArray(d?.transactions)) setTransactions(d.transactions);
        if (d?.billingProviders) setBillingLive(d.billingProviders);
      })
      .catch(() => {});
  }, [account]);

  const todayKey = useMemo(() => {
    const nowKey = new Date().toISOString().slice(0, 10);
    return vault.memories.some((m) => m.dateKey === nowKey)
      ? nowKey
      : vault.memories[0]?.dateKey ?? nowKey;
  }, [vault.memories]);

  const obsidianMarkdown = useMemo(
    () =>
      generateObsidianDailyNote(
        todayKey,
        vault.memories,
        vault.commitments,
        vault.connectors.obsidian.autoWikilinks
      ),
    [todayKey, vault.memories, vault.commitments, vault.connectors.obsidian.autoWikilinks]
  );

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://mnemos-os.vercel.app';

  const handleDirectObsidian = async () => {
    try {
      const res = await syncDirectlyToObsidianFolder(vault);
      onNotify(`Synced ${res.filesWritten} notes directly into "${res.folderName}".`);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Folder sync cancelled.');
    }
  };

  const handleKeepImport = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const memories: MemoryEntry[] = [];
    const commitments: CommitmentItem[] = [];

    for (const file of Array.from(files)) {
      const raw = await file.text();
      try {
        if (file.name.endsWith('.json')) {
          const parsed = parseGoogleKeepTakeoutJson(raw);
          const id = `mem-keep-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
          const dt = new Date(parsed.timestampIso);
          memories.push({
            id,
            timestamp: parsed.timestampIso,
            dateKey: parsed.timestampIso.slice(0, 10),
            timeLabel: dt.toTimeString().slice(0, 5),
            chapter: `${dt.getFullYear()} · Imported Notes`,
            title: parsed.title,
            summary: parsed.content.slice(0, 220),
            rawTranscript: parsed.content,
            category: 'conversation',
            source: 'google-keep-import',
            speakers: ['You'],
            tags: parsed.tags,
            sentiment: 'neutral',
            importance: 2,
            durationSec: 60,
            redactions: [],
            syncedTo: ['google-keep'],
          });
          for (const item of parsed.checklistItems) {
            commitments.push({
              id: `com-keep-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              text: item.text,
              completed: item.completed,
              dueLabel: 'From Google Keep',
              sourceMemoryId: id,
              createdAt: parsed.timestampIso,
            });
          }
        } else {
          const now = new Date();
          memories.push({
            id: `mem-imp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: now.toISOString(),
            dateKey: now.toISOString().slice(0, 10),
            timeLabel: now.toTimeString().slice(0, 5),
            chapter: `${now.getFullYear()} · Imported Notes`,
            title: file.name.replace(/\.(md|txt)$/i, ''),
            summary: raw.trim().slice(0, 220),
            rawTranscript: raw,
            category: 'reflection',
            source: 'obsidian-import',
            speakers: ['You'],
            tags: ['imported'],
            sentiment: 'neutral',
            importance: 2,
            durationSec: 60,
            redactions: [],
            syncedTo: [],
          });
        }
      } catch {
        onNotify(`Skipped "${file.name}" — unsupported format.`);
      }
    }

    if (memories.length > 0) {
      onImportNotes({ memories, commitments, sourceLabel: 'Notes' });
    }
  };

  const handleCheckout = async (provider: 'paystack' | 'stripe') => {
    setCheckoutBusy(true);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          interval: billingInterval,
          currency,
          email: account?.email || authEmail || 'member@recall.app',
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        onNotify(data.error || 'Checkout could not start.');
        return;
      }
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      if (data.plan === 'pro') {
        if (account) {
          onAccountChanged({ ...account, plan: 'pro', subscriptionStatus: 'active' });
        }
        onNotify('Welcome to Recall Pro! Payment recorded successfully.');
        // Refresh transactions
        const authRes = await fetch('/api/auth').then((r) => r.json());
        if (Array.isArray(authRes?.transactions)) setTransactions(authRes.transactions);
      }
    } catch {
      onNotify('Payment request failed. Please try again.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: authMode,
          name: authName,
          email: authEmail,
          password: authPassword,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        onNotify(data.error || 'Sign in failed.');
        return;
      }
      onAccountChanged(data.user);
      setAuthPassword('');
      onNotify(
        authMode === 'register'
          ? `Welcome to Recall, ${data.user.name}!`
          : `Signed in as ${data.user.name}.`
      );
    } catch {
      onNotify('Could not connect to auth service.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    });
    onAccountChanged(null);
    onNotify('Signed out safely.');
  };

  const handleSetPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPasscode.trim().length < 6) {
      onNotify('Use at least 6 characters for your vault passcode.');
      return;
    }
    await onEnablePassphrase(newPasscode.trim());
    setNewPasscode('');
  };

  const handleRunMcp = async () => {
    setMcpRunning(true);
    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: mcpTool, arguments: {} },
        }),
      });
      const txt = await res.text();
      try {
        setMcpOutput(JSON.stringify(JSON.parse(txt), null, 2));
      } catch {
        setMcpOutput(txt);
      }
    } finally {
      setMcpRunning(false);
    }
  };

  const proPriceLabel =
    currency === 'NGN'
      ? billingInterval === 'monthly'
        ? '₦14,900'
        : '₦135,000'
      : billingInterval === 'monthly'
      ? '$9.99'
      : '$89';

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="eyebrow">Connected & Protected</p>
          <h1 className="large-title">Apps, Security & Pro</h1>
          <p className="page-lead">
            Connect Recall to the apps you already use, manage your account & privacy, or upgrade to
            Pro.
          </p>
        </div>
      </div>

      {/* Clean 4-Tab Apple Segmented Bar (Tech details quietly tucked into "Advanced") */}
      <div className="segmented-bar" role="tablist" aria-label="Settings sections">
        <button
          id="hub-tab-apps"
          type="button"
          className={`segmented-btn ${tab === 'apps' ? 'active' : ''}`}
          onClick={() => setTab('apps')}
        >
          Connected Apps
        </button>
        <button
          id="hub-tab-pro"
          type="button"
          className={`segmented-btn ${tab === 'pro' ? 'active' : ''}`}
          onClick={() => setTab('pro')}
        >
          Upgrade to Pro
        </button>
        <button
          id="hub-tab-security"
          type="button"
          className={`segmented-btn ${tab === 'security' ? 'active' : ''}`}
          onClick={() => setTab('security')}
        >
          Account & Security
        </button>
        <button
          id="hub-tab-advanced"
          type="button"
          className={`segmented-btn ${tab === 'advanced' ? 'active' : ''}`}
          onClick={() => setTab('advanced')}
        >
          Advanced
        </button>
      </div>

      {/* 1. SIMPLE HUMAN CONNECTED APPS */}
      {tab === 'apps' && (
        <div className="two-col">
          <section className="apple-card">
            <h2 className="title-2">Obsidian</h2>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
              Save daily reviews and linked People pages straight into your Obsidian vault so your
              graph updates automatically.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <button type="button" className="btn btn-primary" onClick={handleDirectObsidian}>
                <FolderSync size={15} /> Sync Local Obsidian Folder
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <a
                  href={buildObsidianDeepLink(
                    vault.connectors.obsidian.vaultName,
                    `${vault.connectors.obsidian.dailyFolder}/${todayKey}`,
                    obsidianMarkdown
                  )}
                  className="btn btn-sm btn-tinted"
                  style={{ flex: 1 }}
                >
                  <ExternalLink size={14} /> Open App
                </a>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => {
                    downloadObsidianVaultZip(vault);
                    onNotify('Downloaded Obsidian Vault with People links.');
                  }}
                >
                  <Download size={14} /> Export .zip
                </button>
              </div>
            </div>
          </section>

          <section className="apple-card">
            <h2 className="title-2">Google Keep & Notes</h2>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
              Bring your existing Google Keep notes into Recall, or copy today’s checklist straight
              into Keep.
            </p>
            <input
              ref={keepInputRef}
              type="file"
              accept=".json,.md,.txt"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => handleKeepImport(e.target.files)}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => keepInputRef.current?.click()}
              >
                <Upload size={15} /> Import Notes (.json, .md, .txt)
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-tinted"
                  style={{ flex: 1 }}
                  onClick={async () => {
                    await navigator.clipboard.writeText(
                      formatForGoogleKeep(todayKey, vault.memories, vault.commitments)
                    );
                    onNotify('Copied checklist for Google Keep.');
                  }}
                >
                  <Copy size={14} /> Copy for Keep
                </button>
                <a
                  href="https://keep.google.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm"
                  style={{ flex: 1 }}
                >
                  <ExternalLink size={14} /> Open Keep
                </a>
              </div>
            </div>
          </section>

          <section className="apple-card">
            <h2 className="title-2">ChatGPT, Claude & Gemini</h2>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
              Let your favorite AI assistant understand your day and promises without repeating
              yourself. Raw transcripts stay private by default.
            </p>
            <div className="setting-row" style={{ paddingTop: 4 }}>
              <div>
                <div className="setting-title">Share Daily Summaries</div>
                <div className="setting-desc">Allow connected AI assistants to see recaps</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={vault.privacy.mcpPermissions.shareDailySummaries}
                className={`ios-switch ${vault.privacy.mcpPermissions.shareDailySummaries ? 'on' : ''}`}
                onClick={() =>
                  onUpdatePrivacy((p) => ({
                    ...p,
                    mcpPermissions: {
                      ...p.mcpPermissions,
                      shareDailySummaries: !p.mcpPermissions.shareDailySummaries,
                    },
                  }))
                }
              >
                <span className="ios-switch-knob" />
              </button>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-tinted"
              style={{ marginTop: 12 }}
              onClick={async () => {
                await navigator.clipboard.writeText(`${origin}/api/mcp`);
                onNotify('Copied Recall AI connection link.');
              }}
            >
              <Copy size={14} /> Copy AI Connection Link
            </button>
          </section>

          <section className="apple-card">
            <h2 className="title-2">Calendar & Notion</h2>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
              Turn spoken promises into calendar reminders or push daily reviews into Notion.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  downloadCommitmentsIcs(vault.commitments);
                  onNotify('Downloaded Calendar (.ics) file for your open promises.');
                }}
              >
                <Calendar size={15} /> Export Promises to Calendar
              </button>
              <input
                className="input"
                placeholder="Notion Integration Token (optional)"
                type="password"
                value={vault.connectors.notion.apiToken}
                onChange={(e) =>
                  onUpdateConnectors((prev) => ({
                    ...prev,
                    notion: { ...prev.notion, apiToken: e.target.value },
                  }))
                }
              />
            </div>
          </section>
        </div>
      )}

      {/* 2. UPGRADE TO PRO — PAYSTACK (NGN/USD) & STRIPE (USD) */}
      {tab === 'pro' && (
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              marginBottom: 18,
            }}
          >
            <div className="segmented-bar" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`segmented-btn ${billingInterval === 'monthly' ? 'active' : ''}`}
                onClick={() => setBillingInterval('monthly')}
              >
                Monthly
              </button>
              <button
                type="button"
                className={`segmented-btn ${billingInterval === 'annual' ? 'active' : ''}`}
                onClick={() => setBillingInterval('annual')}
              >
                Annual · Save 25%
              </button>
            </div>

            <div className="segmented-bar" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`segmented-btn ${currency === 'USD' ? 'active' : ''}`}
                onClick={() => setCurrency('USD')}
              >
                USD ($)
              </button>
              <button
                type="button"
                className={`segmented-btn ${currency === 'NGN' ? 'active' : ''}`}
                onClick={() => setCurrency('NGN')}
              >
                NGN (₦)
              </button>
            </div>
          </div>

          <div className="two-col" style={{ marginBottom: 18 }}>
            {/* Free Tier */}
            <section className="apple-card">
              <div className="eyebrow" style={{ color: 'var(--label-tertiary)' }}>
                Personal Essentials
              </div>
              <h2 className="title-2" style={{ fontSize: 24, marginBottom: 4 }}>
                Free
              </h2>
              <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 14 }}>
                {currency === 'NGN' ? '₦0' : '$0'}
                <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--label-secondary)' }}>
                  {' '}
                  / forever
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14.2 }}>
                {[
                  'Private on-device memory & passcode lock',
                  'Daily summaries & promise tracking',
                  'Interactive Memory Map',
                  'Obsidian & Google Keep export',
                ].map((feat) => (
                  <div key={feat} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={15} style={{ color: 'var(--sys-green-text)' }} />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn"
                style={{ width: '100%', marginTop: 22 }}
                disabled
              >
                {account?.plan === 'pro' ? 'Included in Pro' : 'Your Current Plan'}
              </button>
            </section>

            {/* Recall Pro Tier */}
            <section
              className="apple-card"
              style={{
                borderColor: 'color-mix(in srgb, var(--sys-blue) 35%, transparent)',
                boxShadow: 'var(--shadow-card-hover)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="eyebrow">Full Personal Intelligence</span>
                <Sparkles size={16} style={{ color: 'var(--sys-blue)' }} />
              </div>
              <h2 className="title-2" style={{ fontSize: 24, marginBottom: 4 }}>
                Recall Pro
              </h2>
              <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 14 }}>
                {proPriceLabel}
                <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--label-secondary)' }}>
                  {' '}
                  / {billingInterval === 'monthly' ? 'month' : 'year'}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14.2 }}>
                {[
                  'Cloud-synced encrypted database across all devices',
                  'Unlimited multi-year memory & deep life evolution',
                  'Live AI assistant & app webhook automations',
                  'Priority exports for Obsidian, Notion & Calendar',
                ].map((feat) => (
                  <div key={feat} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={15} style={{ color: 'var(--sys-blue)' }} />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>

              {account?.plan === 'pro' ? (
                <div className="encryption-badge" style={{ marginTop: 22, justifyContent: 'center' }}>
                  <Check size={15} /> Recall Pro Active
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 22 }}>
                  <button
                    id="pay-paystack-btn"
                    type="button"
                    className="btn btn-primary"
                    disabled={checkoutBusy}
                    onClick={() => handleCheckout('paystack')}
                  >
                    <CreditCard size={15} />
                    {checkoutBusy ? 'Starting Checkout…' : 'Pay with Paystack (Cards / Transfer)'}
                  </button>
                  <button
                    id="pay-stripe-btn"
                    type="button"
                    className="btn btn-tinted"
                    disabled={checkoutBusy}
                    onClick={() => handleCheckout('stripe')}
                  >
                    Pay with Stripe (Global Cards / Apple Pay)
                  </button>
                </div>
              )}
            </section>
          </div>

          {transactions.length > 0 && (
            <section className="apple-card">
              <h2 className="title-2">Billing History</h2>
              <div className="reminder-list">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="reminder-row"
                    style={{ justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14.5 }}>
                        Recall Pro ({tx.provider})
                      </div>
                      <div className="reminder-meta">
                        <span>{tx.createdAt.slice(0, 10)}</span>
                        <span>· Ref {tx.reference.slice(0, 18)}</span>
                      </div>
                    </div>
                    <span className="cat-badge cat-decision">
                      {tx.currency} {(tx.amountMinor / 100).toLocaleString()} · {tx.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* 3. ACCOUNT & SECURITY (Simple, Human, Zero Crypto Jargon) */}
      {tab === 'security' && (
        <div className="two-col">
          <section className="apple-card">
            <div className="section-header">
              <h2 className="title-2" style={{ margin: 0 }}>
                Your Account
              </h2>
              <User size={18} style={{ color: 'var(--sys-blue)' }} />
            </div>

            {account ? (
              <div>
                <div
                  style={{
                    padding: 16,
                    borderRadius: 16,
                    background: 'var(--bg-fill-tertiary)',
                    marginBottom: 16,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{account.name}</div>
                  <div style={{ fontSize: 13.5, color: 'var(--label-secondary)', marginTop: 2 }}>
                    {account.email}
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <span className="cat-badge cat-commitment">
                      {account.plan === 'pro' ? 'Recall Pro Member' : 'Free Plan'}
                    </span>
                  </div>
                </div>
                <button type="button" className="btn btn-sm" onClick={handleLogout}>
                  <LogOut size={14} /> Sign Out
                </button>
              </div>
            ) : (
              <div>
                <div className="segmented-bar" style={{ marginBottom: 14 }}>
                  <button
                    type="button"
                    className={`segmented-btn ${authMode === 'register' ? 'active' : ''}`}
                    onClick={() => setAuthMode('register')}
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${authMode === 'login' ? 'active' : ''}`}
                    onClick={() => setAuthMode('login')}
                  >
                    Sign In
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} style={{ display: 'grid', gap: 11 }}>
                  {authMode === 'register' && (
                    <input
                      id="auth-name-input"
                      className="input"
                      placeholder="Your name"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      required
                    />
                  )}
                  <input
                    id="auth-email-input"
                    type="email"
                    className="input"
                    placeholder="Email address"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    required
                  />
                  <input
                    id="auth-password-input"
                    type="password"
                    className="input"
                    placeholder="Password (min 6 characters)"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    required
                  />
                  <button
                    id="auth-submit-btn"
                    type="submit"
                    className="btn btn-primary"
                    disabled={authBusy}
                  >
                    {authBusy
                      ? 'Please wait…'
                      : authMode === 'register'
                      ? 'Create Secure Account'
                      : 'Sign In'}
                  </button>
                </form>
              </div>
            )}
          </section>

          <section className="apple-card">
            <div className="section-header">
              <h2 className="title-2" style={{ margin: 0 }}>
                Privacy & Vault Lock
              </h2>
              <ShieldCheck size={18} style={{ color: 'var(--sys-green-text)' }} />
            </div>

            <div className="setting-row">
              <div>
                <div className="setting-title">Auto-Hide Sensitive Details</div>
                <div className="setting-desc">Automatically masks emails, phone numbers, and PINs</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={vault.privacy.autoRedactPII}
                className={`ios-switch ${vault.privacy.autoRedactPII ? 'on' : ''}`}
                onClick={() => onUpdatePrivacy((p) => ({ ...p, autoRedactPII: !p.autoRedactPII }))}
              >
                <span className="ios-switch-knob" />
              </button>
            </div>

            <div className="setting-row">
              <div>
                <div className="setting-title">Filter Background Noise</div>
                <div className="setting-desc">Keeps TV and podcast chatter out of your daily highlights</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={vault.privacy.filterBackgroundNoise}
                className={`ios-switch ${vault.privacy.filterBackgroundNoise ? 'on' : ''}`}
                onClick={() =>
                  onUpdatePrivacy((p) => ({
                    ...p,
                    filterBackgroundNoise: !p.filterBackgroundNoise,
                  }))
                }
              >
                <span className="ios-switch-knob" />
              </button>
            </div>

            <form onSubmit={handleSetPasscode} style={{ marginTop: 14 }}>
              <label className="field-label" htmlFor="vault-passcode-input">
                Lock Recall with a Passcode
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="vault-passcode-input"
                  type="password"
                  className="input"
                  placeholder="Enter new passcode…"
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(e.target.value)}
                />
                <button type="submit" className="btn btn-sm btn-primary">
                  <KeyRound size={14} /> Lock
                </button>
              </div>
            </form>

            <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
              {vault.privacy.passphraseProtected && (
                <button type="button" className="btn btn-sm btn-tinted" onClick={onLockVaultNow}>
                  <Lock size={14} /> Lock Now
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm"
                onClick={async () => {
                  const json = await exportEncryptedVaultBlob(vault, 'recall-backup');
                  triggerBlobDownload(
                    new Blob([json], { type: 'application/json' }),
                    `recall-backup-${todayKey}.recall.enc`
                  );
                  onNotify('Downloaded private encrypted backup.');
                }}
              >
                <Download size={14} /> Backup
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => {
                  if (window.confirm('Clear all local memories and promises?')) onResetVault();
                }}
              >
                <Trash2 size={14} /> Clear Data
              </button>
            </div>
          </section>
        </div>
      )}

      {/* 4. ADVANCED / DEVELOPER (All Tech Details Quietly Tucked Away Here) */}
      {tab === 'advanced' && (
        <div className="two-col">
          <section className="apple-card">
            <div className="section-header">
              <h2 className="title-2" style={{ margin: 0 }}>
                Database & Security Status
              </h2>
              <Database size={18} style={{ color: 'var(--sys-blue)' }} />
            </div>
            <div className="code-surface" style={{ marginBottom: 14 }}>
              {`Database Engine: ${
                dbMode === 'neon-postgres' ? 'Neon Serverless Postgres (Connected)' : 'Encrypted Local Vault + Ready for Neon Postgres'
              }
Schema Tables:   users, memories (GIN JSONB), commitments,
                 knowledge_edges, tracking_events,
                 connected_apps, payment_transactions
Vault Cipher:    AES-256-GCM + PBKDF2 (120k iterations)
Fingerprint:     ${meta?.fingerprint ?? 'Active'}
Paystack Mode:   ${billingLive.paystackLive ? 'Live Keys Connected' : 'Sandbox (set PAYSTACK_SECRET_KEY)'}
Stripe Mode:     ${billingLive.stripeLive ? 'Live Keys Connected' : 'Sandbox (set STRIPE_SECRET_KEY)'}
REST API:        ${origin}/api/memories
Tracking API:    ${origin}/api/tracking
MCP Server:      ${origin}/api/mcp`}
            </div>
            <p style={{ fontSize: 13, color: 'var(--label-secondary)', margin: 0 }}>
              Attach a Neon Postgres store in Vercel (<code>DATABASE_URL</code>) and set{' '}
              <code>PAYSTACK_SECRET_KEY</code> or <code>STRIPE_SECRET_KEY</code> to switch from
              local/sandbox mode to live production Postgres & billing with zero code changes.
            </p>
          </section>

          <section className="apple-card">
            <h2 className="title-2">Live MCP & API Tester</h2>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <select
                className="select"
                value={mcpTool}
                onChange={(e) => setMcpTool(e.target.value)}
              >
                <option value="get_daily_recap">get_daily_recap</option>
                <option value="get_knowledge_graph">get_knowledge_graph</option>
                <option value="search_memories">search_memories</option>
                <option value="list_commitments">list_commitments</option>
                <option value="get_behavioral_insights">get_behavioral_insights</option>
              </select>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={mcpRunning}
                onClick={handleRunMcp}
              >
                <Play size={13} /> {mcpRunning ? 'Running…' : 'Test'}
              </button>
            </div>
            <div className="code-surface" style={{ minHeight: 190 }}>
              {mcpOutput || '// Tap Test to call /api/mcp live.'}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
