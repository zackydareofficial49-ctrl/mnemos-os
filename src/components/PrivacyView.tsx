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
    const pass = backupPassphrase.trim() || 'recall-backup-key';
    const json = await exportEncryptedVaultBlob(vault, pass);
    const blob = new Blob([json], { type: 'application/json' });
    triggerBlobDownload(
      blob,
      `recall-encrypted-backup-${new Date().toISOString().slice(0, 10)}.recall.enc`
    );
    onNotify('Exported AES-256-GCM encrypted backup (.recall.enc).');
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
          <p className="eyebrow">Privacy by Design</p>
          <h1 className="large-title">Privacy & Vault</h1>
          <p className="page-lead">
            Your life, remembered — and owned entirely by you. Encryption is standard, never a paid
            upgrade.
          </p>
        </div>
      </div>

      <div className="two-col" style={{ marginBottom: 18 }}>
        <section className="apple-card">
          <div className="section-header">
            <h2 className="title-2" style={{ margin: 0 }}>
              On-Device Encryption
            </h2>
            <ShieldCheck size={19} style={{ color: 'var(--sys-green-text)' }} />
          </div>

          <div
            style={{
              padding: 15,
              borderRadius: 16,
              background: 'var(--bg-fill-tertiary)',
              fontFamily: 'var(--font-mono-apple)',
              fontSize: 12,
              lineHeight: 1.7,
              color: 'var(--label-secondary)',
              marginBottom: 18,
            }}
          >
            <div>
              <strong style={{ color: 'var(--label-primary)' }}>Cipher:</strong> AES-256-GCM ·
              PBKDF2 (120k)
            </div>
            <div>
              <strong style={{ color: 'var(--label-primary)' }}>Storage:</strong> Local IndexedDB (
              {meta ? `${(meta.approxBytes / 1024).toFixed(1)} KB` : '—'})
            </div>
            <div>
              <strong style={{ color: 'var(--label-primary)' }}>Fingerprint:</strong>{' '}
              {meta?.fingerprint ?? 'Initializing…'}
            </div>
            <div>
              <strong style={{ color: 'var(--label-primary)' }}>Protection:</strong>{' '}
              {vault.privacy.passphraseProtected ? 'Passphrase Locked' : 'Device Key'}
            </div>
          </div>

          <form onSubmit={handleSetPassphrase} style={{ marginBottom: 16 }}>
            <label className="field-label" htmlFor="vault-passphrase-input">
              {vault.privacy.passphraseProtected
                ? 'Change Vault Passphrase'
                : 'Lock Vault with Master Passphrase'}
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="vault-passphrase-input"
                type="password"
                className="input"
                placeholder="Min 6 characters…"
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
              className="btn btn-sm btn-tinted"
              style={{ width: '100%', marginBottom: 14 }}
              onClick={onLockVaultNow}
            >
              <Lock size={14} /> Lock Recall Now
            </button>
          )}

          <div style={{ paddingTop: 14, borderTop: '1px solid var(--separator)' }}>
            <label className="field-label" htmlFor="backup-passphrase-input">
              Export Encrypted Backup (.recall.enc)
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="backup-passphrase-input"
                type="password"
                className="input"
                placeholder="Backup passphrase"
                value={backupPassphrase}
                onChange={(e) => setBackupPassphrase(e.target.value)}
              />
              <button type="button" className="btn btn-sm" onClick={handleExportEncrypted}>
                <Download size={14} /> Export
              </button>
            </div>
          </div>
        </section>

        <section className="apple-card">
          <h2 className="title-2">Filtering & Redaction</h2>

          <div className="setting-row">
            <div>
              <div className="setting-title">Strict Local-Only Mode</div>
              <div className="setting-desc">Zero cloud LLM calls — everything stays on-device</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={vault.privacy.localOnlyMode}
              className={`ios-switch ${vault.privacy.localOnlyMode ? 'on' : ''}`}
              onClick={() => onUpdatePrivacy((p) => ({ ...p, localOnlyMode: !p.localOnlyMode }))}
            >
              <span className="ios-switch-knob" />
            </button>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">Automatic PII Redaction</div>
              <div className="setting-desc">Masks emails, phones, cards & PINs before saving</div>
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
              <div className="setting-title">Filter Background Audio</div>
              <div className="setting-desc">Routes TV & podcast chatter into Deep Backlog</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={vault.privacy.filterBackgroundNoise}
              className={`ios-switch ${vault.privacy.filterBackgroundNoise ? 'on' : ''}`}
              onClick={() =>
                onUpdatePrivacy((p) => ({ ...p, filterBackgroundNoise: !p.filterBackgroundNoise }))
              }
            >
              <span className="ios-switch-knob" />
            </button>
          </div>

          <div style={{ marginTop: 16 }}>
            <label className="field-label" htmlFor="vad-range">
              Voice Detection Sensitivity ({Math.round(vault.privacy.vadSensitivity * 100)}%)
            </label>
            <input
              id="vad-range"
              type="range"
              min={0.15}
              max={0.85}
              step={0.05}
              style={{ width: '100%', accentColor: 'var(--sys-blue)' }}
              value={vault.privacy.vadSensitivity}
              onChange={(e) =>
                onUpdatePrivacy((p) => ({ ...p, vadSensitivity: Number(e.target.value) }))
              }
            />
          </div>

          <div style={{ marginTop: 16 }}>
            <label className="field-label" htmlFor="custom-redact-term">
              Custom Redaction Terms
            </label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <input
                id="custom-redact-term"
                className="input"
                placeholder="Add private keyword…"
                value={customTermInput}
                onChange={(e) => setCustomTermInput(e.target.value)}
              />
              <button type="button" className="btn btn-sm btn-tinted" onClick={addCustomTerm}>
                Add
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {vault.privacy.customRedactTerms.map((term) => (
                <span key={term} className="meta-chip">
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

      <div className="two-col" style={{ marginBottom: 18 }}>
        <section className="apple-card">
          <h2 className="title-2">Live Redaction Test</h2>
          <label className="field-label" htmlFor="pii-sandbox-input">
            Sample Transcript
          </label>
          <textarea
            id="pii-sandbox-input"
            className="textarea"
            rows={2}
            value={testPiiInput}
            onChange={(e) => setTestPiiInput(e.target.value)}
          />
          <div className="transcript-box" style={{ marginTop: 10 }}>
            <div className="transcript-heading">
              Stored Output · {previewRedaction.redactions.length} masked
            </div>
            {previewRedaction.cleaned}
          </div>
        </section>

        <section className="apple-card">
          <h2 className="title-2">Optional AI Engine (BYOK)</h2>
          <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
            Recall works offline by default. Optionally supply your own Gemini or OpenAI key for
            enhanced synthesis (toggle off Strict Local-Only Mode above).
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
                <option value="local">On-Device Engine (Free, Offline)</option>
                <option value="gemini">Google Gemini (BYOK)</option>
                <option value="openai">OpenAI (BYOK)</option>
              </select>
            </div>

            {vault.privacy.byokProvider !== 'local' && (
              <div>
                <label className="field-label" htmlFor="byok-key">
                  API Key (encrypted locally)
                </label>
                <input
                  id="byok-key"
                  type="password"
                  className="input"
                  placeholder="Paste API key…"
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

      <section className="apple-card">
        <div className="section-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="title-2" style={{ margin: 0 }}>
              Free Privacy, Always
            </h2>
            <p style={{ fontSize: 14, color: 'var(--label-secondary)', margin: '4px 0 0' }}>
              Local transcription, AES-256 encryption, daily summaries, and Obsidian/Keep sync are
              always $0. Optional Pro ($9.99/mo) adds encrypted multi-device sync.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => {
              if (window.confirm('Clear all memories and commitments from your local vault?')) {
                onResetVault();
              }
            }}
          >
            <Trash2 size={14} /> Clear Vault
          </button>
        </div>
      </section>
    </div>
  );
}
