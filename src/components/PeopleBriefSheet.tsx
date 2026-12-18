'use client';

import React, { useMemo } from 'react';
import { ArrowUpRight, Check, HeartHandshake, Sparkles, X } from 'lucide-react';
import { buildPersonBrief } from '@/lib/signatureFeatures';
import { CommitmentItem, MemoryEntry } from '@/types/memory';

interface PeopleBriefSheetProps {
  personName: string;
  memories: MemoryEntry[];
  commitments: CommitmentItem[];
  onClose: () => void;
  onToggleCommitment: (id: string) => void;
  onOpenMemory: (memoryId: string) => void;
}

export function PeopleBriefSheet({
  personName,
  memories,
  commitments,
  onClose,
  onToggleCommitment,
  onOpenMemory,
}: PeopleBriefSheetProps) {
  const brief = useMemo(
    () => buildPersonBrief(personName, memories, commitments),
    [personName, memories, commitments]
  );

  const initials = personName
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Pre-meeting brief for ${personName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-card" style={{ maxWidth: 580, maxHeight: '88vh', overflowY: 'auto' }}>
        <div className="section-header" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: 'var(--sys-blue-soft)',
                color: 'var(--sys-blue)',
                fontWeight: 700,
                fontSize: 16,
                display: 'grid',
                placeItems: 'center',
              }}
            >
              {initials}
            </div>
            <div>
              <p className="eyebrow" style={{ marginBottom: 1 }}>
                10-Second Pre-Meeting Brief
              </p>
              <h2 className="title-2" style={{ margin: 0, fontSize: 22 }}>
                {brief.name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ width: 32, padding: 0 }}
            onClick={onClose}
            aria-label="Close brief"
          >
            <X size={17} />
          </button>
        </div>

        {/* Relationship Quick Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 10,
            marginBottom: 16,
          }}
        >
          <div className="metric-tile" style={{ padding: '10px 12px' }}>
            <div className="metric-label">Last Talked</div>
            <div style={{ fontWeight: 700, fontSize: 14.5 }}>{brief.lastTalkedDate}</div>
          </div>
          <div className="metric-tile" style={{ padding: '10px 12px' }}>
            <div className="metric-label">Shared Moments</div>
            <div style={{ fontWeight: 700, fontSize: 14.5 }}>{brief.totalInteractions}</div>
          </div>
          <div className="metric-tile" style={{ padding: '10px 12px' }}>
            <div className="metric-label">Energy Signal</div>
            <div
              style={{
                fontWeight: 700,
                fontSize: 14.5,
                color:
                  brief.energyTone === 'Energizing'
                    ? 'var(--sys-green-text)'
                    : brief.energyTone === 'Intense'
                    ? 'var(--sys-orange-text)'
                    : 'var(--label-primary)',
              }}
            >
              {brief.energyTone}
            </div>
          </div>
        </div>

        {/* Open Promises You Owe Them */}
        <div style={{ marginBottom: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              fontWeight: 700,
              color: 'var(--label-primary)',
              marginBottom: 8,
            }}
          >
            <HeartHandshake size={15} style={{ color: 'var(--sys-blue)' }} />
            Open Promises With {brief.name} ({brief.openPromises.length})
          </div>

          {brief.openPromises.length === 0 ? (
            <div
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                background: 'var(--bg-fill-tertiary)',
                fontSize: 13.5,
                color: 'var(--label-secondary)',
              }}
            >
              All caught up — no unfulfilled promises right now.
            </div>
          ) : (
            <div className="reminder-list">
              {brief.openPromises.map((c) => (
                <div key={c.id} className="reminder-row" style={{ padding: '10px 0' }}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={c.completed}
                    className={`reminder-circle ${c.completed ? 'checked' : ''}`}
                    onClick={() => onToggleCommitment(c.id)}
                  >
                    {c.completed && <Check size={13} strokeWidth={3} />}
                  </button>
                  <div>
                    <div className="reminder-text">{c.text}</div>
                    {c.dueLabel && (
                      <div className="reminder-meta">
                        <span>{c.dueLabel}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Remembered Preferences & Context */}
        <div style={{ marginBottom: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              fontWeight: 700,
              color: 'var(--label-primary)',
              marginBottom: 8,
            }}
          >
            <Sparkles size={15} style={{ color: 'var(--sys-orange)' }} />
            What Matters to {brief.name}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {brief.preferencesAndContext.map((clue, idx) => (
              <div
                key={idx}
                style={{
                  padding: '10px 13px',
                  borderRadius: 12,
                  background: 'var(--bg-fill-tertiary)',
                  fontSize: 13.5,
                  color: 'var(--label-secondary)',
                  lineHeight: 1.48,
                }}
              >
                {clue}
              </div>
            ))}
          </div>
        </div>

        {/* Recent Shared Moments */}
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Recent History</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {brief.recentMemories.map((m) => (
              <button
                key={m.id}
                type="button"
                className="vault-row"
                style={{
                  background: 'var(--bg-fill-tertiary)',
                  marginBottom: 0,
                  padding: '10px 13px',
                }}
                onClick={() => {
                  onClose();
                  onOpenMemory(m.id);
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <span style={{ fontWeight: 650, fontSize: 13.8 }}>{m.title}</span>
                  <ArrowUpRight size={14} style={{ color: 'var(--sys-blue)', flexShrink: 0 }} />
                </div>
                <div style={{ fontSize: 12, color: 'var(--label-tertiary)', marginTop: 2 }}>
                  {m.dateKey} · {m.summary.slice(0, 96)}…
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
