'use client';

import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Share2, ShieldCheck, X } from 'lucide-react';
import { CommitmentItem, MemoryEntry } from '@/types/memory';

interface ShareMomentSheetProps {
  memory: MemoryEntry;
  commitments: CommitmentItem[];
  sharedBy: string;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function ShareMomentSheet({
  memory,
  commitments,
  sharedBy,
  onClose,
  onNotify,
}: ShareMomentSheetProps) {
  const linkedCommitments = commitments.filter((c) => c.sourceMemoryId === memory.id);
  const [includeCommitments, setIncludeCommitments] = useState(true);
  const [creating, setCreating] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleGenerateLink = async () => {
    setCreating(true);
    try {
      const res = await fetch('/api/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: memory.title.includes('—')
            ? memory.title.split('—').slice(1).join('—').trim()
            : memory.title,
          dateKey: memory.dateKey,
          timeLabel: memory.timeLabel,
          summary: memory.summary,
          participants: memory.speakers,
          commitments: includeCommitments
            ? linkedCommitments.map((c) => ({
                text: c.text,
                dueLabel: c.dueLabel,
                person: c.person,
              }))
            : [],
          sharedBy,
        }),
      });
      const data = await res.json();
      if (data.ok && data.shareUrl) {
        setShareUrl(data.shareUrl);
        onNotify('Mutual Takeaway link created — private transcripts stayed sealed.');
      } else {
        onNotify(data.error || 'Could not create share link.');
      }
    } catch {
      onNotify('Share request failed.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    onNotify('Share link copied to clipboard.');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Share mutual takeaway card"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-card" style={{ maxWidth: 540 }}>
        <div className="section-header" style={{ marginBottom: 10 }}>
          <div>
            <p className="eyebrow" style={{ marginBottom: 2 }}>
              Mutual-Consent Takeaway
            </p>
            <h2 className="title-2" style={{ margin: 0 }}>
              Share Moment Card
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ width: 32, padding: 0 }}
            onClick={onClose}
            aria-label="Close"
          >
            <X size={17} />
          </button>
        </div>

        <div className="encryption-badge" style={{ marginBottom: 14 }}>
          <ShieldCheck size={15} />
          Only the clean summary and agreed next steps are shared — raw transcripts never leave your
          vault.
        </div>

        {/* Live Card Preview */}
        <div
          style={{
            padding: 16,
            borderRadius: 16,
            background: 'var(--bg-fill-tertiary)',
            border: '1px solid var(--separator)',
            marginBottom: 14,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--label-tertiary)' }}>
            {memory.dateKey} · {memory.timeLabel} · {memory.speakers.join(' & ')}
          </div>
          <div style={{ fontWeight: 700, fontSize: 15.5, margin: '4px 0 6px' }}>{memory.title}</div>
          <div style={{ fontSize: 13.8, color: 'var(--label-secondary)', lineHeight: 1.5 }}>
            {memory.summary}
          </div>

          {includeCommitments && linkedCommitments.length > 0 && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--separator)' }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--sys-blue)', marginBottom: 4 }}>
                AGREED NEXT STEPS
              </div>
              {linkedCommitments.map((c) => (
                <div key={c.id} style={{ fontSize: 13, color: 'var(--label-primary)' }}>
                  • {c.text} {c.dueLabel ? `(${c.dueLabel})` : ''}
                </div>
              ))}
            </div>
          )}
        </div>

        {linkedCommitments.length > 0 && (
          <div className="setting-row" style={{ padding: '6px 0 14px', borderBottom: 'none' }}>
            <div>
              <div className="setting-title">Include Agreed Promises ({linkedCommitments.length})</div>
              <div className="setting-desc">Recipients can add them to their calendar in one tap</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={includeCommitments}
              className={`ios-switch ${includeCommitments ? 'on' : ''}`}
              onClick={() => setIncludeCommitments((v) => !v)}
            >
              <span className="ios-switch-knob" />
            </button>
          </div>
        )}

        {shareUrl ? (
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input" value={shareUrl} readOnly />
              <button type="button" className="btn btn-primary btn-sm" onClick={handleCopy}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <a
              href={shareUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-tinted btn-sm"
              style={{ width: '100%' }}
            >
              <ExternalLink size={14} /> Preview Shared Card
            </a>
          </div>
        ) : (
          <button
            id="create-share-card-btn"
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={creating}
            onClick={handleGenerateLink}
          >
            <Share2 size={15} />
            {creating ? 'Creating Takeaway Link…' : 'Create Shareable Takeaway Link'}
          </button>
        )}
      </div>
    </div>
  );
}
