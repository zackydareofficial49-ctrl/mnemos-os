'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Cable,
  Lock,
  Moon,
  Shield,
  Sparkles,
  Sun,
  SunMedium,
} from 'lucide-react';
import { processTranscriptLocally } from '@/lib/intelligence';
import { loadVault, resetVaultToEmpty, saveVault, VaultMeta } from '@/lib/vault';
import { CommitmentItem, ConnectorState, MemoryEntry, PrivacySettings, VaultState } from '@/types/memory';
import { AmbientCaptureBar } from './AmbientCaptureBar';
import { ConnectorsView } from './ConnectorsView';
import { PrivacyView } from './PrivacyView';
import { ReflectView } from './ReflectView';
import { TodayView } from './TodayView';
import { VaultView } from './VaultView';

type ViewId = 'today' | 'vault' | 'reflect' | 'connectors' | 'privacy';

export function MnemosApp() {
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
      const saved = window.localStorage.getItem('mnemos_theme');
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
    const t = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Register PWA Service Worker
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  // Sync theme attribute to DOM
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    window.localStorage.setItem('mnemos_theme', next);
  };

  // Load Encrypted IndexedDB Vault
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
        if (mounted) notify('Could not initialize local IndexedDB vault.');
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
        notify('Vault decrypted locally.');
      }
    } catch {
      setUnlockError('Incorrect passphrase. AES-GCM authentication failed.');
    }
  };

  const handleIngestTranscript = useCallback(
    async (
      text: string,
      options?: { source?: 'ambient-mic' | 'quick-note' | 'simulated'; customTitle?: string; durationSec?: number }
    ) => {
      if (!vault) return;
      const { memory, extractedCommitments } = processTranscriptLocally(text, vault.privacy, options);
      const next: VaultState = {
        ...vault,
        memories: [memory, ...vault.memories],
        commitments: [...extractedCommitments, ...vault.commitments],
      };
      await persistVault(next);

      const extras: string[] = [];
      if (memory.category === 'backlog') extras.push('routed to Deep Backlog');
      if (extractedCommitments.length > 0)
        extras.push(`${extractedCommitments.length} commitment(s) extracted`);
      if (memory.redactions.length > 0) extras.push(`${memory.redactions.length} PII redacted`);

      notify(
        `Encrypted & saved "${memory.title.slice(0, 42)}"${extras.length ? ` (${extras.join(', ')})` : ''}.`
      );
    },
    [vault, persistVault, notify]
  );

  const handleToggleCommitment = useCallback(
    async (id: string) => {
      if (!vault) return;
      const next: VaultState = {
        ...vault,
        commitments: vault.commitments.map((c) =>
          c.id === id ? { ...c, completed: !c.completed } : c
        ),
      };
      await persistVault(next);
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
      notify('Commitment added to local vault.');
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
      notify('Memory permanently deleted from encrypted vault.');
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
        `Imported ${memories.length} note(s) and ${commitments.length} checklist task(s) from ${sourceLabel}.`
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
      notify('Vault re-encrypted with your AES-256-GCM master passphrase.');
    },
    [vault, persistVault, notify]
  );

  const handleResetVault = useCallback(async () => {
    const cleared = await resetVaultToEmpty(vault?.privacy);
    setVault(cleared);
    notify('Local encrypted vault cleared.');
  }, [vault, notify]);

  const jumpToMemory = (memoryId: string) => {
    setFocusedMemoryId(memoryId);
    setActiveView('vault');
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
        <div className="modal-card" style={{ maxWidth: 420, textAlign: 'center' }}>
          <div className="brand-mark" style={{ margin: '0 auto 14px', width: 42, height: 42 }}>
            <Lock size={19} color="#F7F5F0" />
          </div>
          <h1 className="page-title" style={{ fontSize: 30, marginBottom: 6 }}>
            Mnemos Vault Locked
          </h1>
          <p style={{ fontSize: 13.8, color: 'var(--ink-secondary)', marginTop: 0 }}>
            Enter your master passphrase to decrypt your local IndexedDB memory archive.
          </p>
          <form onSubmit={handleUnlock} style={{ display: 'grid', gap: 10, marginTop: 18 }}>
            <input
              type="password"
              className="input"
              placeholder="Master passphrase"
              value={unlockInput}
              onChange={(e) => setUnlockInput(e.target.value)}
              autoFocus
            />
            {unlockError && (
              <div style={{ fontSize: 12.5, color: 'var(--accent-live)' }}>{unlockError}</div>
            )}
            <button type="submit" className="btn btn-primary">
              Decrypt Vault Locally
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
          color: 'var(--ink-secondary)',
          fontSize: 14,
        }}
      >
        Decrypting local memory vault…
      </main>
    );
  }

  const navItems: Array<{
    id: ViewId;
    label: string;
    icon: React.ReactNode;
    badge?: string | number;
  }> = [
    {
      id: 'today',
      label: 'Today',
      icon: <SunMedium size={17} />,
      badge: vault.commitments.filter((c) => !c.completed).length,
    },
    {
      id: 'vault',
      label: 'Memory Vault',
      icon: <Archive size={17} />,
      badge: vault.memories.length,
    },
    { id: 'reflect', label: 'Reflect & Ask', icon: <Sparkles size={17} /> },
    { id: 'connectors', label: 'Connectors & MCP', icon: <Cable size={17} /> },
    { id: 'privacy', label: 'Privacy & Vault', icon: <Shield size={17} /> },
  ];

  return (
    <div className="mnemos-shell">
      {/* Desktop Left Navigation Rail */}
      <aside className="mnemos-rail" aria-label="Primary navigation">
        <div>
          <div className="brand-lockup">
            <div className="brand-mark">
              <div className="brand-dot" />
            </div>
            <div>
              <div className="brand-name">Mnemos</div>
              <div className="brand-sub">Personal Memory OS</div>
            </div>
          </div>

          <nav className="rail-nav">
            {navItems.map((item) => (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                type="button"
                className={`rail-link ${activeView === item.id ? 'active' : ''}`}
                onClick={() => setActiveView(item.id)}
              >
                <span className="rail-link-left">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && <span className="rail-badge">{item.badge}</span>}
              </button>
            ))}
          </nav>
        </div>

        <div className="rail-footer">
          <div className="vault-status-pill">
            <Lock size={13} />
            AES-256-GCM · Local Vault
          </div>
          {meta && <div className="vault-fingerprint">SHA {meta.fingerprint}</div>}
          <div className="rail-utility-row">
            <button
              id="theme-toggle-btn"
              type="button"
              className="btn btn-sm"
              style={{ flex: 1 }}
              onClick={toggleTheme}
            >
              {theme === 'light' ? <Moon size={13} /> : <Sun size={13} />}
              {theme === 'light' ? 'Espresso' : 'Parchment'}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="mnemos-main">
        <AmbientCaptureBar
          privacy={vault.privacy}
          onIngestTranscript={handleIngestTranscript}
          onNotify={notify}
        />

        <main className="mnemos-content">
          {activeView === 'today' && (
            <TodayView
              memories={vault.memories}
              commitments={vault.commitments}
              onToggleCommitment={handleToggleCommitment}
              onAddCommitment={handleAddCommitment}
              onOpenVault={(memId) => {
                if (memId) setFocusedMemoryId(memId);
                setActiveView('vault');
              }}
              onOpenConnectors={() => setActiveView('connectors')}
              onNotify={notify}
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

      {/* Mobile PWA Bottom Navigation */}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mobile-nav-btn ${activeView === item.id ? 'active' : ''}`}
            onClick={() => setActiveView(item.id)}
          >
            {item.icon}
            <span>{item.label.split(' ')[0]}</span>
          </button>
        ))}
      </nav>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
