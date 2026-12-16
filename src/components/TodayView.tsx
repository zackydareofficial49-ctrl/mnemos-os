'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { buildGoogleCalendarUrl, formatForGoogleKeep, generateObsidianDailyNote } from '@/lib/connectors';
import { CommitmentItem, MemoryEntry } from '@/types/memory';

interface TodayViewProps {
  memories: MemoryEntry[];
  commitments: CommitmentItem[];
  onToggleCommitment: (id: string) => void;
  onAddCommitment: (text: string, dueLabel?: string) => void;
  onOpenVault: (focusMemoryId?: string) => void;
  onOpenConnectors: () => void;
  onNotify: (msg: string) => void;
}

export function TodayView({
  memories,
  commitments,
  onToggleCommitment,
  onAddCommitment,
  onOpenVault,
  onOpenConnectors,
  onNotify,
}: TodayViewProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showBacklog, setShowBacklog] = useState(false);
  const [showEveningRecap, setShowEveningRecap] = useState(false);
  const [newCommitment, setNewCommitment] = useState('');

  const todayKey = useMemo(() => {
    const nowKey = new Date().toISOString().slice(0, 10);
    const hasToday = memories.some((m) => m.dateKey === nowKey);
    return hasToday ? nowKey : memories[0]?.dateKey ?? nowKey;
  }, [memories]);

  const formattedDate = useMemo(() => {
    const parsed = new Date(`${todayKey}T12:00:00`);
    return parsed.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  }, [todayKey]);

  const todaySignificant = useMemo(
    () =>
      memories
        .filter((m) => m.dateKey === todayKey && m.category !== 'backlog')
        .sort((a, b) => a.timeLabel.localeCompare(b.timeLabel)),
    [memories, todayKey]
  );

  const todayBacklog = useMemo(
    () => memories.filter((m) => m.dateKey === todayKey && m.category === 'backlog'),
    [memories, todayKey]
  );

  const stats = useMemo(() => {
    const conversations = memories.filter((m) => m.category !== 'backlog').length;
    const ideas = memories.filter((m) => m.category === 'idea').length;
    const openCommitments = commitments.filter((c) => !c.completed).length;
    return { conversations, ideas, openCommitments };
  }, [memories, commitments]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAddCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommitment.trim()) return;
    onAddCommitment(newCommitment.trim(), 'Added today');
    setNewCommitment('');
  };

  const copyForKeep = async () => {
    const text = formatForGoogleKeep(todayKey, memories, commitments);
    await navigator.clipboard.writeText(text);
    onNotify('Daily recap copied in Google Keep format.');
  };

  const copyForObsidian = async () => {
    const md = generateObsidianDailyNote(todayKey, memories, commitments, true);
    await navigator.clipboard.writeText(md);
    onNotify('Obsidian Markdown daily note copied to clipboard.');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="page-eyebrow">{formattedDate} · Personal Memory OS</p>
          <h1 className="page-title">Your day in review</h1>
          <p className="page-subtitle">
            Significant conversations distilled locally; low-signal audio archived quietly in your
            searchable deep backlog.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            id="evening-recap-btn"
            type="button"
            className="btn"
            onClick={() => setShowEveningRecap((v) => !v)}
          >
            <FileText size={15} />
            {showEveningRecap ? 'Hide 9 PM Recap' : '9 PM Evening Recap'}
          </button>
          <button
            id="explore-vault-btn"
            type="button"
            className="btn btn-primary"
            onClick={() => onOpenVault()}
          >
            Explore memory vault
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* Key Daily Metrics */}
      <section className="stats-strip" aria-label="Memory summary statistics">
        <div className="stat-cell">
          <div className="stat-label">Recorded memories</div>
          <div className="stat-value">{stats.conversations}</div>
          <div className="stat-note">{todaySignificant.length} significant today</div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">New ideas</div>
          <div className="stat-value">{stats.ideas}</div>
          <div className="stat-note">Auto-indexed in vault</div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">Open commitments</div>
          <div className="stat-value">{stats.openCommitments}</div>
          <div className="stat-note">{commitments.filter((c) => c.completed).length} completed</div>
        </div>
      </section>

      {showEveningRecap && (
        <section className="surface-card" style={{ marginBottom: 22 }}>
          <div className="section-row">
            <div>
              <h2 className="section-heading" style={{ margin: 0 }}>
                9:00 PM Daily Synthesis
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ink-secondary)' }}>
                Ready to push to Obsidian, Google Keep, or your personal AI agent via MCP.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={copyForObsidian}>
                <Copy size={13} /> Obsidian MD
              </button>
              <button type="button" className="btn btn-sm" onClick={copyForKeep}>
                <Copy size={13} /> Google Keep
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={onOpenConnectors}>
                Sync Connectors
              </button>
            </div>
          </div>

          <div className="code-block" style={{ whiteSpace: 'pre-wrap' }}>
            {formatForGoogleKeep(todayKey, memories, commitments)}
          </div>
        </section>
      )}

      {/* Main Split: Significant Moments + Outstanding Commitments */}
      <div className="today-grid">
        <section className="surface-card">
          <div className="section-row">
            <h2 className="section-heading" style={{ margin: 0 }}>
              Significant moments
            </h2>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-muted)' }}>
              {todaySignificant.length} distilled
            </span>
          </div>

          {todaySignificant.length === 0 ? (
            <p style={{ color: 'var(--ink-secondary)', fontSize: 14 }}>
              No significant moments captured yet today. Click <strong>Start Ambient Listen</strong>{' '}
              or <strong>Capture / Simulate</strong> above to record your first conversation.
            </p>
          ) : (
            <div className="timeline-list">
              {todaySignificant.map((m) => {
                const isExpanded = Boolean(expandedIds[m.id]);
                return (
                  <article key={m.id} className="moment-row">
                    <div className="moment-time">{m.timeLabel}</div>
                    <div>
                      <div className="moment-title-row">
                        <h3 className="moment-title">{m.title}</h3>
                        <span className={`category-tag cat-${m.category}`}>{m.category}</span>
                      </div>
                      <p className="moment-summary">{m.summary}</p>

                      <div className="moment-meta-row">
                        {m.speakers.length > 0 && (
                          <span className="tag-chip">{m.speakers.join(' · ')}</span>
                        )}
                        {m.redactions.length > 0 && (
                          <span
                            className="tag-chip"
                            style={{
                              background: 'var(--accent-safe-soft)',
                              color: 'var(--accent-safe)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <ShieldCheck size={12} /> {m.redactions.length} PII redacted
                          </span>
                        )}
                        {m.syncedTo.map((target) => (
                          <span key={target} className="tag-chip">
                            synced:{target}
                          </span>
                        ))}

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ marginLeft: 'auto', padding: '3px 8px' }}
                          onClick={() => toggleExpand(m.id)}
                        >
                          {isExpanded ? (
                            <>
                              Hide transcript <ChevronUp size={13} />
                            </>
                          ) : (
                            <>
                              Full transcript <ChevronDown size={13} />
                            </>
                          )}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="transcript-drawer">
                          <div className="transcript-drawer-label">
                            Encrypted Local Transcript · {Math.round(m.durationSec / 60) || 1}m
                          </div>
                          {m.rawTranscript}
                          {m.deepBacklogNotes && (
                            <div
                              style={{
                                marginTop: 10,
                                paddingTop: 8,
                                borderTop: '1px dashed var(--border-strong)',
                                fontSize: 12.5,
                                color: 'var(--ink-muted)',
                              }}
                            >
                              <strong>Filtered Deep Backlog Note:</strong> {m.deepBacklogNotes}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Collapsible Deep Backlog Section */}
          {todayBacklog.length > 0 && (
            <div
              style={{
                marginTop: 18,
                paddingTop: 14,
                borderTop: '1px dashed var(--border-strong)',
              }}
            >
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ width: '100%', justifyContent: 'space-between' }}
                onClick={() => setShowBacklog((b) => !b)}
              >
                <span>
                  Filtered Deep Backlog ({todayBacklog.length} low-signal / background clip
                  {todayBacklog.length > 1 ? 's' : ''} hidden from recap)
                </span>
                {showBacklog ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {showBacklog && (
                <div style={{ marginTop: 10 }}>
                  {todayBacklog.map((b) => (
                    <div key={b.id} className="transcript-drawer" style={{ marginTop: 8 }}>
                      <div className="transcript-drawer-label">
                        {b.timeLabel} · {b.title}
                      </div>
                      <p style={{ margin: '0 0 6px' }}>{b.summary}</p>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{b.rawTranscript}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Outstanding Commitments Column */}
        <aside className="surface-card">
          <div className="section-row">
            <h2 className="section-heading" style={{ margin: 0 }}>
              Commitments
            </h2>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-muted)' }}>
              {stats.openCommitments} open
            </span>
          </div>

          <div className="commitment-list">
            {commitments.map((c) => (
              <div key={c.id} className="commitment-item">
                <input
                  id={`commit-check-${c.id}`}
                  type="checkbox"
                  className="commitment-checkbox"
                  checked={c.completed}
                  onChange={() => onToggleCommitment(c.id)}
                  aria-label={`Mark "${c.text}" completed`}
                />
                <div className="commitment-body">
                  <div className={`commitment-text ${c.completed ? 'done' : ''}`}>{c.text}</div>
                  <div className="commitment-sub">
                    {c.dueLabel && <span>{c.dueLabel}</span>}
                    {c.person && <span>· {c.person}</span>}
                    {c.sourceMemoryId && (
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{
                          border: 'none',
                          padding: 0,
                          fontSize: 11.5,
                          textDecoration: 'underline',
                          color: 'var(--ink-secondary)',
                        }}
                        onClick={() => onOpenVault(c.sourceMemoryId)}
                      >
                        source
                      </button>
                    )}
                    {!c.completed && (
                      <a
                        href={buildGoogleCalendarUrl(c)}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          marginLeft: 'auto',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          color: 'var(--ink-secondary)',
                          textDecoration: 'none',
                        }}
                        title="Add to Google Calendar"
                      >
                        <CalendarPlus size={12} /> Cal
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddCommitment}
            style={{ display: 'flex', gap: 8, marginTop: 14 }}
          >
            <input
              id="add-commitment-input"
              className="input"
              placeholder="Add commitment..."
              value={newCommitment}
              onChange={(e) => setNewCommitment(e.target.value)}
            />
            <button type="submit" className="btn btn-sm" aria-label="Add commitment">
              <Plus size={15} />
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
