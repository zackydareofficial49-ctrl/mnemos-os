'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Lock,
  Moon,
  Network,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  SunMedium,
} from 'lucide-react';
import { processTranscriptLocally } from '@/lib/intelligence';
import { createInitialCapsules } from '@/lib/signatureFeatures';
import { loadVault, resetVaultToEmpty, saveVault, VaultMeta } from '@/lib/vault';
import {
  CommitmentItem,
  ConnectorState,
  DecisionCapsule,
  MemoryEntry,
  PrivacySettings,
  VaultState,
} from '@/types/memory';
import { AmbientCaptureBar } from './AmbientCaptureBar';
import { AccountInfo, AppsAndBillingView } from './AppsAndBillingView';
import { GraphView } from './GraphView';
import { MyDataView } from './MyDataView';
import { PeopleBriefSheet } from './PeopleBriefSheet';
import { ReflectView } from './ReflectView';
import { ShareMomentSheet } from './ShareMomentSheet';
import { TodayView } from './TodayView';

type ViewId = 'today' | 'graph' | 'data' | 'ask' | 'hub';

export function RecallApp() {
  const [vault, setVault] = useState<VaultState | null>(null);
  const [meta, setMeta] = useState<VaultMeta | null>(null);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [activePassphrase, setActivePassphrase] = useState<string | undefined>(undefined);
  const [unlockInput, setUnlockInput] = useState('');
  const [unlockError, setUnlockError] = useState('');

  const [activeView, setActiveView] = useState<ViewId>('today');
  const [dataSection, setDataSection] = useState<'tracking' | 'capsules' | 'mirror' | 'archive'>(
    'tracking'
  );
  const [hubInitialTab, setHubInitialTab] = useState<'apps' | 'pro' | 'security' | 'advanced'>(
    'apps'
  );
  const [focusedMemoryId, setFocusedMemoryId] = useState<string | null>(null);
  const [briefPerson, setBriefPerson] = useState<string | null>(null);
  const [sharingMemory, setSharingMemory] = useState<MemoryEntry | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('recall_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'light';
  });
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    fetch('/api/auth')
      .then((r) => r.json())
      .then((d) => {
        if (d?.authenticated && d.user) setAccount(d.user);
      })
      .catch(() => {});
  }, []);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    window.localStorage.setItem('recall_theme', next);
  };

  useEffect(() => {
    let mounted = true;
    loadVault()
      .then((res) => {
        if (!mounted) return;
        setMeta(res.meta);
        if (res.status === 'locked') {
          setIsLocked(true);
        } else if (res.state) {
          setVault(res.state);
          setIsLocked(false);
        }
      })
      .catch(() => {
        if (mounted) notify('Could not open local memory vault.');
      });
    return () => {
      mounted = false;
    };
  }, [notify]);

  const capsules = useMemo<DecisionCapsule[]>(() => {
    if (!vault) return [];
    return vault.capsules && vault.capsules.length > 0
      ? vault.capsules
      : createInitialCapsules(vault.updatedAt.slice(0, 10));
  }, [vault]);

  const persistVault = useCallback(
    async (nextState: VaultState, passOverride?: string) => {
      setVault(nextState);
      const updatedMeta = await saveVault(nextState, passOverride ?? activePassphrase);
      setMeta(updatedMeta);
    },
    [activePassphrase]
  );

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError('');
    try {
      const res = await loadVault(unlockInput.trim());
      if (res.status === 'unlocked' && res.state) {
        setActivePassphrase(unlockInput.trim());
        setVault(res.state);
        setMeta(res.meta);
        setIsLocked(false);
        setUnlockInput('');
        notify('Recall unlocked.');
      }
    } catch {
      setUnlockError('Incorrect passcode. Please try again.');
    }
  };

  const handleIngestTranscript = useCallback(
    async (
      text: string,
      options?: {
        source?: 'ambient-mic' | 'quick-note' | 'unspoken-thought' | 'simulated';
        customTitle?: string;
        durationSec?: number;
      }
    ) => {
      if (!vault) return;
      const { memory, extractedCommitments } = processTranscriptLocally(
        text,
        vault.privacy,
        options
      );
      const next: VaultState = {
        ...vault,
        memories: [memory, ...vault.memories],
        commitments: [...extractedCommitments, ...vault.commitments],
      };
      await persistVault(next);

      fetch('/api/tracking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'memory.captured',
          sourceApp: options?.source || 'recall',
          durationSec: memory.durationSec,
          payload: { category: memory.category, tags: memory.tags },
        }),
      }).catch(() => {});

      const extras: string[] = [];
      if (extractedCommitments.length > 0) extras.push(`${extractedCommitments.length} promise(s)`);
      if (memory.redactions.length > 0) extras.push('private info hidden');

      notify(
        `Saved "${memory.title.slice(0, 38)}"${extras.length ? ` · ${extras.join(', ')}` : ''}`
      );
    },
    [vault, persistVault, notify]
  );

  const handleToggleCommitment = useCallback(
    async (id: string) => {
      if (!vault) return;
      await persistVault({
        ...vault,
        commitments: vault.commitments.map((c) =>
          c.id === id ? { ...c, completed: !c.completed } : c
        ),
      });
    },
    [vault, persistVault]
  );

  const handleAddCommitment = useCallback(
    async (text: string, dueLabel?: string, sourceMemoryId?: string) => {
      if (!vault) return;
      const item: CommitmentItem = {
        id: `com-${Date.now()}`,
        text,
        completed: false,
        dueLabel,
        sourceMemoryId,
        createdAt: new Date().toISOString(),
        syncedTo: [],
      };
      await persistVault({ ...vault, commitments: [item, ...vault.commitments] });
      notify('Added to promises.');
    },
    [vault, persistVault, notify]
  );

  const handleReviewCapsule = useCallback(
    async (
      id: string,
      outcome: 'worked' | 'mixed' | 'changed_mind',
      reflectionNote: string
    ) => {
      if (!vault) return;
      const updatedCapsules = capsules.map((c) =>
        c.id === id
          ? { ...c, status: 'reviewed' as const, actualOutcome: outcome, reflectionNote }
          : c
      );
      await persistVault({ ...vault, capsules: updatedCapsules });
      notify('Decision outcome logged to your life track record.');
    },
    [vault, capsules, persistVault, notify]
  );

  const handleAddCapsule = useCallback(
    async (title: string, expectedOutcome: string, horizonDays: 30 | 90 | 365) => {
      if (!vault) return;
      const today = new Date().toISOString().slice(0, 10);
      const unlockAt = new Date(Date.now() + horizonDays * 86400_000).toISOString().slice(0, 10);
      const newCap: DecisionCapsule = {
        id: `cap-${Date.now()}`,
        title,
        decisionText: title,
        expectedOutcome,
        sealedAt: today,
        unlockAt,
        horizonDays,
        status: 'sealed',
      };
      await persistVault({ ...vault, capsules: [newCap, ...capsules] });
      notify(`Time Capsule sealed — Recall will resurface it in ${horizonDays} days.`);
    },
    [vault, capsules, persistVault, notify]
  );

  const handleReviveGhostIdea = useCallback(
    async (idea: MemoryEntry) => {
      await handleAddCommitment(
        `Revisit idea: ${idea.title.includes('—') ? idea.title.split('—').slice(1).join('—').trim() : idea.title}`,
        'Revived from Ghost Ideas',
        idea.id
      );
    },
    [handleAddCommitment]
  );

  const handleDeleteMemory = useCallback(
    async (id: string) => {
      if (!vault) return;
      await persistVault({
        ...vault,
        memories: vault.memories.filter((m) => m.id !== id),
      });
      notify('Deleted from your memory.');
    },
    [vault, persistVault, notify]
  );

  const handleUpdateConnectors = useCallback(
    async (updater: (prev: ConnectorState) => ConnectorState) => {
      if (!vault) return;
      await persistVault({ ...vault, connectors: updater(vault.connectors) });
    },
    [vault, persistVault]
  );

  const handleUpdatePrivacy = useCallback(
    async (updater: (prev: PrivacySettings) => PrivacySettings) => {
      if (!vault) return;
      await persistVault({ ...vault, privacy: updater(vault.privacy) });
    },
    [vault, persistVault]
  );

  const handleImportNotes = useCallback(
    async ({
      memories,
      commitments,
      sourceLabel,
    }: {
      memories: MemoryEntry[];
      commitments: CommitmentItem[];
      sourceLabel: string;
    }) => {
      if (!vault) return;
      await persistVault({
        ...vault,
        memories: [...memories, ...vault.memories],
        commitments: [...commitments, ...vault.commitments],
      });
      notify(`Imported ${memories.length} note(s) from ${sourceLabel}.`);
    },
    [vault, persistVault, notify]
  );

  const handleEnablePassphrase = useCallback(
    async (passphrase: string) => {
      if (!vault) return;
      const next: VaultState = {
        ...vault,
        privacy: { ...vault.privacy, passphraseProtected: true },
      };
      setActivePassphrase(passphrase);
      await persistVault(next, passphrase);
      notify('Passcode lock enabled.');
    },
    [vault, persistVault, notify]
  );

  const handleResetVault = useCallback(async () => {
    const cleared = await resetVaultToEmpty(vault?.privacy);
    setVault(cleared);
    notify('All local memories cleared.');
  }, [vault, notify]);

  const navigateTo = useCallback((view: ViewId) => {
    setActiveView(view);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const openDataSection = useCallback(
    (tab: 'tracking' | 'capsules' | 'mirror' | 'archive' = 'tracking') => {
      setDataSection(tab);
      navigateTo('data');
    },
    [navigateTo]
  );

  const openHub = useCallback(
    (initial: 'apps' | 'pro' | 'security' | 'advanced') => {
      setHubInitialTab(initial);
      navigateTo('hub');
    },
    [navigateTo]
  );

  const jumpToMemory = (memoryId?: string) => {
    setFocusedMemoryId(memoryId ?? null);
    setDataSection('archive');
    navigateTo('data');
  };

  if (isLocked) {
    return (
      <main
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: 20,
          position: 'relative',
          zIndex: 1,
        }}
      >
        <div className="sheet-card" style={{ maxWidth: 390, textAlign: 'center' }}>
          <div className="brand-squircle" style={{ margin: '0 auto 16px', width: 48, height: 48 }}>
            <Lock size={21} color="#FFFFFF" />
          </div>
          <h1 className="large-title" style={{ fontSize: 28, marginBottom: 6 }}>
            Recall is Locked
          </h1>
          <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
            Enter your passcode to view your private memories.
          </p>
          <form onSubmit={handleUnlock} style={{ display: 'grid', gap: 10, marginTop: 18 }}>
            <input
              type="password"
              className="input"
              placeholder="Passcode"
              value={unlockInput}
              onChange={(e) => setUnlockInput(e.target.value)}
              autoFocus
            />
            {unlockError && (
              <div style={{ fontSize: 13, color: 'var(--sys-red)' }}>{unlockError}</div>
            )}
            <button type="submit" className="btn btn-primary">
              Unlock
            </button>
          </form>
        </div>
      </main>
    );
  }

  if (!vault) {
    return (
      <main
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          color: 'var(--label-secondary)',
          fontSize: 14.5,
        }}
      >
        Opening Recall…
      </main>
    );
  }

  const navItems: Array<{
    id: ViewId;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'today',
      label: 'Today',
      shortLabel: 'Today',
      icon: <SunMedium size={18} />,
      badge: vault.commitments.filter((c) => !c.completed).length,
    },
    {
      id: 'graph',
      label: 'Memory Map',
      shortLabel: 'Map',
      icon: <Network size={18} />,
    },
    {
      id: 'data',
      label: 'My Data',
      shortLabel: 'Data',
      icon: <Activity size={18} />,
      badge: vault.memories.length,
    },
    {
      id: 'ask',
      label: 'Ask Recall',
      shortLabel: 'Ask',
      icon: <Sparkles size={18} />,
    },
    {
      id: 'hub',
      label: 'Apps & Pro',
      shortLabel: 'Apps',
      icon: <SlidersHorizontal size={18} />,
    },
  ];

  return (
    <div className="apple-shell">
      <aside className="apple-sidebar" aria-label="Main navigation">
        <div>
          <div className="brand-lockup">
            <div className="brand-squircle">
              <div className="brand-ring">
                <div className="brand-core" />
              </div>
            </div>
            <div>
              <div className="brand-name">Recall</div>
              <div className="brand-tagline">Your life, remembered.</div>
            </div>
          </div>

          <nav className="sidebar-nav">
            {navItems.map((item) => (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                type="button"
                className={`sidebar-item ${activeView === item.id ? 'active' : ''}`}
                onClick={() => navigateTo(item.id)}
              >
                <span className="sidebar-item-left">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && <span className="sidebar-count">{item.badge}</span>}
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <button
            id="sidebar-account-btn"
            type="button"
            className="encryption-badge"
            style={{
              border: 'none',
              width: '100%',
              justifyContent: 'space-between',
              background: account?.plan === 'pro' ? 'var(--sys-blue-soft)' : 'var(--sys-green-soft)',
              color: account?.plan === 'pro' ? 'var(--sys-blue)' : 'var(--sys-green-text)',
            }}
            onClick={() => openHub(account ? 'pro' : 'security')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <ShieldCheck size={14} />
              {account ? account.name : 'Private Vault'}
            </span>
            <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>
              {account?.plan === 'pro' ? 'Pro' : 'Free'}
            </span>
          </button>

          <button
            id="theme-toggle-btn"
            type="button"
            className="btn btn-sm"
            style={{ width: '100%' }}
            onClick={toggleTheme}
          >
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
            {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
          </button>
        </div>
      </aside>

      <div className="apple-main">
        <AmbientCaptureBar
          privacy={vault.privacy}
          memories={vault.memories}
          commitments={vault.commitments}
          onIngestTranscript={handleIngestTranscript}
          onJumpToMemory={jumpToMemory}
          onNotify={notify}
        />

        <main className="apple-content">
          {activeView === 'today' && (
            <TodayView
              memories={vault.memories}
              commitments={vault.commitments}
              capsules={capsules}
              onToggleCommitment={handleToggleCommitment}
              onAddCommitment={handleAddCommitment}
              onOpenPersonBrief={setBriefPerson}
              onShareMemory={setSharingMemory}
              onOpenGraph={() => navigateTo('graph')}
              onOpenData={openDataSection}
              onOpenApps={() => openHub('apps')}
              onOpenVault={jumpToMemory}
              onNotify={notify}
            />
          )}

          {activeView === 'graph' && (
            <GraphView memories={vault.memories} onOpenMemory={jumpToMemory} />
          )}

          {activeView === 'data' && (
            <MyDataView
              key={`${dataSection}-${focusedMemoryId ?? ''}`}
              vault={vault}
              capsules={capsules}
              initialSection={dataSection}
              focusedMemoryId={focusedMemoryId}
              onClearFocus={() => setFocusedMemoryId(null)}
              onDeleteMemory={handleDeleteMemory}
              onReviewCapsule={handleReviewCapsule}
              onAddCapsule={handleAddCapsule}
              onReviveGhostIdea={handleReviveGhostIdea}
              onOpenPersonBrief={setBriefPerson}
              onShareMemory={setSharingMemory}
              onOpenGraph={() => navigateTo('graph')}
              onOpenApps={() => openHub('apps')}
              onNotify={notify}
            />
          )}

          {activeView === 'ask' && (
            <ReflectView
              memories={vault.memories}
              commitments={vault.commitments}
              privacy={vault.privacy}
              onJumpToMemory={jumpToMemory}
            />
          )}

          {activeView === 'hub' && (
            <AppsAndBillingView
              key={hubInitialTab}
              vault={vault}
              meta={meta}
              account={account}
              initialTab={hubInitialTab}
              onAccountChanged={setAccount}
              onUpdateConnectors={handleUpdateConnectors}
              onUpdatePrivacy={handleUpdatePrivacy}
              onImportNotes={handleImportNotes}
              onEnablePassphrase={handleEnablePassphrase}
              onLockVaultNow={() => {
                setVault(null);
                setActivePassphrase(undefined);
                setIsLocked(true);
              }}
              onResetVault={handleResetVault}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <nav className="mobile-glass-bar" aria-label="Mobile navigation">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mobile-tab-btn ${activeView === item.id ? 'active' : ''}`}
            onClick={() => navigateTo(item.id)}
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </button>
        ))}
      </nav>

      {/* Pre-Meeting People Brief Frosted Sheet */}
      {briefPerson && (
        <PeopleBriefSheet
          personName={briefPerson}
          memories={vault.memories}
          commitments={vault.commitments}
          onClose={() => setBriefPerson(null)}
          onToggleCommitment={handleToggleCommitment}
          onOpenMemory={jumpToMemory}
        />
      )}

      {/* Mutual-Consent Shared Moment Sheet */}
      {sharingMemory && (
        <ShareMomentSheet
          memory={sharingMemory}
          commitments={vault.commitments}
          sharedBy={account?.name || 'Recall Member'}
          onClose={() => setSharingMemory(null)}
          onNotify={notify}
        />
      )}

      {toast && (
        <div className="apple-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
