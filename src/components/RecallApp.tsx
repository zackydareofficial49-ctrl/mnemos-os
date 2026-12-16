'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  BookOpen,
  Cable,
  Lock,
  Moon,
  Network,
  Shield,
  Sparkles,
  Sun,
  SunMedium,
} from 'lucide-react';
import { processTranscriptLocally } from '@/lib/intelligence';
import { loadVault, resetVaultToEmpty, saveVault, VaultMeta } from '@/lib/vault';
import {
  CommitmentItem,
  ConnectorState,
  MemoryEntry,
  PrivacySettings,
  VaultState,
} from '@/types/memory';
import { AmbientCaptureBar } from './AmbientCaptureBar';
import { ConnectorsView } from './ConnectorsView';
import { EvolutionView } from './EvolutionView';
import { GraphView } from './GraphView';
import { PrivacyView } from './PrivacyView';
import { ReflectView } from './ReflectView';
import { TodayView } from './TodayView';
import { VaultView } from './VaultView';

type ViewId = 'today' | 'graph' | 'evolution' | 'vault' | 'reflect' | 'connectors' | 'privacy';

export function RecallApp() {
  const [vault, setVault] = useState<VaultState | null>(null);
  const [meta, setMeta] = useState<VaultMeta | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [activePassphrase, setActivePassphrase] = useState<string | undefined>(undefined);
  const [unlockInput, setUnlockInput] = useState('');
  const [unlockError, setUnlockError] = useState('');

  const [activeView, setActiveView] = useState<ViewId>('today');
  const [focusedMemoryId, setFocusedMemoryId] = useState<string | null>(null);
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
        if (mounted) notify('Could not initialize local encrypted vault.');
      });
    return () => {
      mounted = false;
    };
  }, [notify]);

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
        notify('Vault unlocked locally.');
      }
    } catch {
      setUnlockError('Incorrect passphrase. AES-GCM authentication failed.');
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

      const extras: string[] = [];
      if (memory.category === 'backlog') extras.push('routed to Backlog');
      if (extractedCommitments.length > 0)
        extras.push(`${extractedCommitments.length} commitment(s)`);
      if (memory.redactions.length > 0) extras.push(`${memory.redactions.length} PII redacted`);

      notify(
        `Added to graph: "${memory.title.slice(0, 38)}"${extras.length ? ` · ${extras.join(', ')}` : ''}`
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
    async (text: string, dueLabel?: string) => {
      if (!vault) return;
      const item: CommitmentItem = {
        id: `com-${Date.now()}`,
        text,
        completed: false,
        dueLabel,
        createdAt: new Date().toISOString(),
        syncedTo: [],
      };
      await persistVault({ ...vault, commitments: [item, ...vault.commitments] });
      notify('Added to commitments.');
    },
    [vault, persistVault, notify]
  );

  const handleDeleteMemory = useCallback(
    async (id: string) => {
      if (!vault) return;
      await persistVault({
        ...vault,
        memories: vault.memories.filter((m) => m.id !== id),
      });
      notify('Memory deleted from vault.');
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
      notify(
        `Imported ${memories.length} note(s) and ${commitments.length} task(s) from ${sourceLabel}.`
      );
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
      notify('Vault encrypted with your master passphrase.');
    },
    [vault, persistVault, notify]
  );

  const handleResetVault = useCallback(async () => {
    const cleared = await resetVaultToEmpty(vault?.privacy);
    setVault(cleared);
    notify('Local vault cleared.');
  }, [vault, notify]);

  const navigateTo = useCallback((view: ViewId) => {
    setActiveView(view);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const jumpToMemory = (memoryId: string) => {
    setFocusedMemoryId(memoryId);
    navigateTo('vault');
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
        <div className="sheet-card" style={{ maxWidth: 400, textAlign: 'center' }}>
          <div className="brand-squircle" style={{ margin: '0 auto 16px', width: 48, height: 48 }}>
            <Lock size={21} color="#FFFFFF" />
          </div>
          <h1 className="large-title" style={{ fontSize: 28, marginBottom: 6 }}>
            Recall is Locked
          </h1>
          <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
            Enter your master passphrase to decrypt your local vault.
          </p>
          <form onSubmit={handleUnlock} style={{ display: 'grid', gap: 10, marginTop: 18 }}>
            <input
              type="password"
              className="input"
              placeholder="Passphrase"
              value={unlockInput}
              onChange={(e) => setUnlockInput(e.target.value)}
              autoFocus
            />
            {unlockError && (
              <div style={{ fontSize: 13, color: 'var(--sys-red)' }}>{unlockError}</div>
            )}
            <button type="submit" className="btn btn-primary">
              Unlock Locally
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

  const libraryNav: Array<{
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
      label: 'Knowledge Graph',
      shortLabel: 'Graph',
      icon: <Network size={18} />,
    },
    {
      id: 'evolution',
      label: 'Life & Evolution',
      shortLabel: 'Life',
      icon: <BookOpen size={18} />,
    },
    {
      id: 'vault',
      label: 'Vault',
      shortLabel: 'Vault',
      icon: <Archive size={18} />,
      badge: vault.memories.length,
    },
    {
      id: 'reflect',
      label: 'Ask Recall',
      shortLabel: 'Ask',
      icon: <Sparkles size={18} />,
    },
  ];

  const systemNav: Array<{
    id: ViewId;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'connectors', label: 'Connectors & MCP', icon: <Cable size={18} /> },
    { id: 'privacy', label: 'Privacy & Vault', icon: <Shield size={18} /> },
  ];

  return (
    <div className="apple-shell">
      {/* macOS Frosted Liquid Glass Sidebar */}
      <aside className="apple-sidebar" aria-label="Primary navigation">
        <div>
          <div className="brand-lockup">
            <div className="brand-squircle">
              <div className="brand-ring">
                <div className="brand-core" />
              </div>
            </div>
            <div>
              <div className="brand-name">Recall</div>
              <div className="brand-tagline">Your existence, interconnected.</div>
            </div>
          </div>

          <div className="sidebar-section-label">Knowledge</div>
          <nav className="sidebar-nav" style={{ marginBottom: 18 }}>
            {libraryNav.map((item) => (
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

          <div className="sidebar-section-label">Infrastructure</div>
          <nav className="sidebar-nav">
            {systemNav.map((item) => (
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
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="encryption-badge">
            <Lock size={13} />
            On-Device AES-256
          </div>
          {meta && <div className="vault-sha">SHA {meta.fingerprint}</div>}
          <button
            id="theme-toggle-btn"
            type="button"
            className="btn btn-sm"
            style={{ width: '100%' }}
            onClick={toggleTheme}
          >
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
            {theme === 'light' ? 'Dark Appearance' : 'Light Appearance'}
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="apple-main">
        <AmbientCaptureBar
          privacy={vault.privacy}
          onIngestTranscript={handleIngestTranscript}
          onNotify={notify}
        />

        <main className="apple-content">
          {activeView === 'today' && (
            <TodayView
              memories={vault.memories}
              commitments={vault.commitments}
              onToggleCommitment={handleToggleCommitment}
              onAddCommitment={handleAddCommitment}
              onOpenVault={(memId) => {
                if (memId) setFocusedMemoryId(memId);
                navigateTo('vault');
              }}
              onOpenConnectors={() => navigateTo('connectors')}
              onNotify={notify}
            />
          )}

          {activeView === 'graph' && (
            <GraphView memories={vault.memories} onOpenMemory={jumpToMemory} />
          )}

          {activeView === 'evolution' && (
            <EvolutionView
              memories={vault.memories}
              commitments={vault.commitments}
              onOpenMemory={jumpToMemory}
              onOpenGraph={() => navigateTo('graph')}
            />
          )}

          {activeView === 'vault' && (
            <VaultView
              memories={vault.memories}
              commitments={vault.commitments}
              focusedMemoryId={focusedMemoryId}
              onClearFocus={() => setFocusedMemoryId(null)}
              onDeleteMemory={handleDeleteMemory}
              onNotify={notify}
            />
          )}

          {activeView === 'reflect' && (
            <ReflectView
              memories={vault.memories}
              commitments={vault.commitments}
              privacy={vault.privacy}
              onJumpToMemory={jumpToMemory}
            />
          )}

          {activeView === 'connectors' && (
            <ConnectorsView
              vault={vault}
              onUpdateConnectors={handleUpdateConnectors}
              onUpdatePrivacy={handleUpdatePrivacy}
              onImportNotes={handleImportNotes}
              onNotify={notify}
            />
          )}

          {activeView === 'privacy' && (
            <PrivacyView
              vault={vault}
              meta={meta}
              onUpdatePrivacy={handleUpdatePrivacy}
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

      {/* Floating Liquid Glass Mobile Tab Bar */}
      <nav className="mobile-glass-bar" aria-label="Mobile navigation">
        {libraryNav.map((item) => (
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

      {toast && (
        <div className="apple-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
