'use client';

import React, { useState } from 'react';
import { Download, KeyRound, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import { triggerBlobDownload } from '@/lib/connectors';
import { redactSensitiveText } from '@/lib/intelligence';
import { exportEncryptedVaultBlob, VaultMeta } from '@/lib/vault';
import { PrivacySettings, VaultState } from '@/types/memory';

interface PrivacyViewProps {
  vault: VaultState;
  meta: VaultMeta | null;
  onUpdatePrivacy: (updater: (prev: PrivacySettings) => PrivacySettings) => void;
  onEnablePassphrase: (passphrase: string) => Promise<void>;
  onLockVaultNow: () => void;
  onResetVault: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function PrivacyView({
  vault,
  meta,
  onUpdatePrivacy,
  onEnablePassphrase,
  onLockVaultNow,
  onResetVault,
  onNotify,
}: PrivacyViewProps) {
  const [newPassphrase, setNewPassphrase] = useState('');
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [customTermInput, setCustomTermInput] = useState('');
  const [testPiiInput, setTestPiiInput] = useState(
    'Send invoice to alex@company.io, call 555-234-8891, passcode is 948201.'
  );

  const previewRedaction = redactSensitiveText(testPiiInput, vault.privacy);

  const handleSetPassphrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassphrase.trim().length < 6) {
      onNotify('Choose a vault passphrase of at least 6 characters.');
      return;
    }
    await onEnablePassphrase(newPassphrase.trim());
    setNewPassphrase('');
  };

  const handleExportEncrypted = async () => {
    const pass = backupPassphrase.trim() || 'mnemos-backup-key';
    const json = await exportEncryptedVaultBlob(vault, pass);
    const blob = new Blob([json], { type: 'application/json' });
    triggerBlobDownload(blob, `mnemos-encrypted-backup-${new Date().toISOString().slice(0, 10)}.mnemos.enc`);
    onNotify('Exported AES-256-GCM encrypted vault backup (.mnemos.enc).');
  };

  const addCustomTerm = () => {
    const t = customTermInput.trim();
    if (!t) return;
    onUpdatePrivacy((p) => ({
      ...p,
      customRedactTerms: Array.from(new Set([...p.customRedactTerms, t])),
    }));
    setCustomTermInput('');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="page-eyebrow">Zero-Knowledge Architecture · Local First</p>
          <h1 className="page-title">Privacy & Vault Security</h1>
          <p className="page-subtitle">
            Your life. Your memory. Your intelligence. Your data. Privacy is a core foundation — not
            a paid add-on.
          </p>
        </div>
      </div>

      <div className="two-col" style={{ marginBottom: 18 }}>
        {/* Encryption & Passphrase Card */}
        <section className="surface-card">
          <div className="section-row">
            <h2 className="section-heading" style={{ margin: 0 }}>
              AES-256-GCM Vault Encryption
            </h2>
            <ShieldCheck size={18} style={{ color: 'var(--accent-safe)' }} />
          </div>

          <div
            style={{
              padding: 13,
              borderRadius: 10,
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              marginBottom: 16,
            }}
          >
            <div>CIPHER: WebCrypto AES-256-GCM + PBKDF2 (120k iters)</div>
            <div>STORAGE: Local IndexedDB ({meta ? `${(meta.approxBytes / 1024).toFixed(1)} KB` : '—'})</div>
            <div>FINGERPRINT: {meta?.fingerprint ?? 'Initializing…'}</div>
            <div>LOCK MODE: {vault.privacy.passphraseProtected ? 'Passphrase-Locked' : 'Device Key'}</div>
          </div>

          <form onSubmit={handleSetPassphrase} style={{ marginBottom: 16 }}>
            <label className="field-label" htmlFor="vault-passphrase-input">
              {vault.privacy.passphraseProtected
                ? 'Rotate Vault Master Passphrase'
                : 'Protect Vault with Master Passphrase'}
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="vault-passphrase-input"
                type="password"
                className="input"
                placeholder="Min 6 characters..."
                value={newPassphrase}
                onChange={(e) => setNewPassphrase(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm">
                <KeyRound size={14} /> Set
              </button>
            </div>
          </form>

          {vault.privacy.passphraseProtected && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ width: '100%', marginBottom: 14 }}
              onClick={onLockVaultNow}
            >
              <Lock size={14} /> Lock Vault Screen Now
            </button>
          )}

          <div style={{ paddingTop: 14, borderTop: '1px solid var(--border-hairline)' }}>
            <label className="field-label" htmlFor="backup-passphrase-input">
              Export Encrypted Backup (.mnemos.enc)
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="backup-passphrase-input"
                type="password"
                className="input"
                placeholder="Backup encryption passphrase"
                value={backupPassphrase}
                onChange={(e) => setBackupPassphrase(e.target.value)}
              />
              <button type="button" className="btn btn-sm" onClick={handleExportEncrypted}>
                <Download size={14} /> Export
              </button>
            </div>
          </div>
        </section>

        {/* PII Redaction & Ambient Controls */}
        <section className="surface-card">
          <h2 className="section-heading">On-Device Filtering & Redaction</h2>

          <div className="toggle-row">
            <div>
              <div className="toggle-title">Strict Local-Only Intelligence</div>
              <div className="toggle-desc">Zero external LLM requests — run 100% on-device</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={vault.privacy.localOnlyMode}
              className={`switch ${vault.privacy.localOnlyMode ? 'on' : ''}`}
              onClick={() =>
                onUpdatePrivacy((p) => ({ ...p, localOnlyMode: !p.localOnlyMode }))
              }
            >
              <span className="switch-knob" />
            </button>
          </div>

          <div className="toggle-row">
            <div>
              <div className="toggle-title">Automatic PII Redaction</div>
              <div className="toggle-desc">Masks emails, phones, cards, PINs & custom secrets before saving</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={vault.privacy.autoRedactPII}
              className={`switch ${vault.privacy.autoRedactPII ? 'on' : ''}`}
              onClick={() =>
                onUpdatePrivacy((p) => ({ ...p, autoRedactPII: !p.autoRedactPII }))
              }
            >
              <span className="switch-knob" />
            </button>
          </div>

          <div className="toggle-row">
            <div>
              <div className="toggle-title">Filter Background Media & Noise</div>
              <div className="toggle-desc">Routes TV, podcasts, and low-signal speech into Deep Backlog</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={vault.privacy.filterBackgroundNoise}
              className={`switch ${vault.privacy.filterBackgroundNoise ? 'on' : ''}`}
              onClick={() =>
                onUpdatePrivacy((p) => ({
                  ...p,
                  filterBackgroundNoise: !p.filterBackgroundNoise,
                }))
              }
            >
              <span className="switch-knob" />
            </button>
          </div>

          <div style={{ marginTop: 14 }}>
            <label className="field-label" htmlFor="vad-range">
              VAD Speech Sensitivity ({Math.round(vault.privacy.vadSensitivity * 100)}%)
            </label>
            <input
              id="vad-range"
              type="range"
              min={0.15}
              max={0.85}
              step={0.05}
              style={{ width: '100%', accentColor: 'var(--ink-primary)' }}
              value={vault.privacy.vadSensitivity}
              onChange={(e) =>
                onUpdatePrivacy((p) => ({ ...p, vadSensitivity: Number(e.target.value) }))
              }
            />
          </div>

          <div style={{ marginTop: 14 }}>
            <label className="field-label" htmlFor="custom-redact-term">
              Custom Redaction Terms
            </label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
                id="custom-redact-term"
                className="input"
                placeholder="Add private keyword..."
                value={customTermInput}
                onChange={(e) => setCustomTermInput(e.target.value)}
              />
              <button type="button" className="btn btn-sm" onClick={addCustomTerm}>
                Add
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {vault.privacy.customRedactTerms.map((term) => (
                <span key={term} className="tag-chip">
                  {term}{' '}
                  <button
                    type="button"
                    style={{ border: 'none', background: 'transparent', padding: '0 2px' }}
                    onClick={() =>
                      onUpdatePrivacy((p) => ({
                        ...p,
                        customRedactTerms: p.customRedactTerms.filter((x) => x !== term),
                      }))
                    }
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Live PII Redaction Sandbox + Optional BYOK Model */}
      <div className="two-col" style={{ marginBottom: 18 }}>
        <section className="surface-card">
          <h2 className="section-heading">Live Redaction Sandbox</h2>
          <label className="field-label" htmlFor="pii-sandbox-input">
            Test Input
          </label>
          <textarea
            id="pii-sandbox-input"
            className="textarea"
            rows={2}
            value={testPiiInput}
            onChange={(e) => setTestPiiInput(e.target.value)}
          />
          <div className="transcript-drawer" style={{ marginTop: 10 }}>
            <div className="transcript-drawer-label">
              Output Stored in Vault ({previewRedaction.redactions.length} masked)
            </div>
            {previewRedaction.cleaned}
          </div>
        </section>

        <section className="surface-card">
          <h2 className="section-heading">Optional BYOK Intelligence Engine</h2>
          <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginTop: 0 }}>
            Works 100% locally by default. Optionally connect your own Gemini or OpenAI key for
            enhanced synthesis (disable Strict Local-Only Mode above to activate).
          </p>

          <div style={{ display: 'grid', gap: 10 }}>
            <div>
              <label className="field-label" htmlFor="byok-provider">
                Provider
              </label>
              <select
                id="byok-provider"
                className="select"
                value={vault.privacy.byokProvider}
                onChange={(e) =>
                  onUpdatePrivacy((p) => ({
                    ...p,
                    byokProvider: e.target.value as PrivacySettings['byokProvider'],
                  }))
                }
              >
                <option value="local">Local On-Device Engine (Free, Offline)</option>
                <option value="gemini">Google Gemini (BYOK)</option>
                <option value="openai">OpenAI (BYOK)</option>
              </select>
            </div>

            {vault.privacy.byokProvider !== 'local' && (
              <div>
                <label className="field-label" htmlFor="byok-key">
                  API Key (encrypted locally in IndexedDB)
                </label>
                <input
                  id="byok-key"
                  type="password"
                  className="input"
                  placeholder="Paste API key..."
                  value={vault.privacy.byokApiKey}
                  onChange={(e) =>
                    onUpdatePrivacy((p) => ({ ...p, byokApiKey: e.target.value }))
                  }
                />
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Transparent Philosophy & Danger Zone */}
      <section className="surface-card">
        <div className="section-row">
          <div>
            <h2 className="section-heading" style={{ margin: 0 }}>
              Privacy-First Plan Architecture
            </h2>
            <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', margin: '4px 0 0' }}>
              Core encryption, local transcription, daily recaps, and Obsidian/Keep export are
              always free ($0). Optional Pro ($9.99/mo) covers end-to-end encrypted multi-device
              sync and deep longitudinal reports.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => {
              if (window.confirm('Clear all memories and commitments from your local encrypted vault?')) {
                onResetVault();
              }
            }}
          >
            <Trash2 size={14} /> Clear Local Vault
          </button>
        </div>
      </section>
    </div>
  );
}
