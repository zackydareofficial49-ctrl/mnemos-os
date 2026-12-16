'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import {
  buildGoogleCalendarUrl,
  formatForGoogleKeep,
  generateObsidianDailyNote,
} from '@/lib/connectors';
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
    onNotify('Daily recap copied for Google Keep.');
  };

  const copyForObsidian = async () => {
    const md = generateObsidianDailyNote(todayKey, memories, commitments, true);
    await navigator.clipboard.writeText(md);
    onNotify('Obsidian Markdown daily note copied.');
  };

  return (
    <div>
      {/* Apple Journal-Style Hero Summary */}
      <section className="hero-summary-card" aria-label="Daily overview">
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 18,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <p className="eyebrow">{formattedDate}</p>
            <h1 className="large-title">Your day in review</h1>
            <p className="page-lead">
              Meaningful conversations, ideas, and promises — distilled quietly on your device.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              id="evening-recap-btn"
              type="button"
              className="btn btn-tinted"
              onClick={() => setShowEveningRecap((v) => !v)}
            >
              <FileText size={15} />
              {showEveningRecap ? 'Hide Recap' : '9 PM Recap'}
            </button>
            <button
              id="explore-vault-btn"
              type="button"
              className="btn btn-primary"
              onClick={() => onOpenVault()}
            >
              Open Vault
              <ArrowRight size={15} />
            </button>
          </div>
        </div>

        <div className="hero-metrics-grid">
          <div className="metric-tile">
            <div className="metric-label">Memories</div>
            <div className="metric-num">{stats.conversations}</div>
            <div className="metric-sub">{todaySignificant.length} significant today</div>
          </div>
          <div className="metric-tile">
            <div className="metric-label">Ideas</div>
            <div className="metric-num">{stats.ideas}</div>
            <div className="metric-sub">Indexed locally</div>
          </div>
          <div className="metric-tile">
            <div className="metric-label">Commitments</div>
            <div className="metric-num">{stats.openCommitments}</div>
            <div className="metric-sub">
              {commitments.filter((c) => c.completed).length} completed
            </div>
          </div>
        </div>
      </section>

      {showEveningRecap && (
        <section className="apple-card" style={{ marginBottom: 20 }}>
          <div className="section-header">
            <div>
              <h2 className="title-2" style={{ margin: 0 }}>
                9:00 PM Evening Recap
              </h2>
              <p style={{ margin: '3px 0 0', fontSize: 13.5, color: 'var(--label-secondary)' }}>
                Export to Obsidian, Google Keep, or share with your AI assistant via MCP.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={copyForObsidian}>
                <Copy size={13} /> Obsidian
              </button>
              <button type="button" className="btn btn-sm" onClick={copyForKeep}>
                <Copy size={13} /> Google Keep
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={onOpenConnectors}>
                Connectors
              </button>
            </div>
          </div>
          <div className="code-surface" style={{ whiteSpace: 'pre-wrap' }}>
            {formatForGoogleKeep(todayKey, memories, commitments)}
          </div>
        </section>
      )}

      {/* Main Split: Moments Timeline + Apple Reminders Commitments */}
      <div className="split-main">
        <section className="apple-card">
          <div className="section-header">
            <h2 className="title-2" style={{ margin: 0 }}>
              Significant moments
            </h2>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--label-tertiary)' }}>
              {todaySignificant.length} today
            </span>
          </div>

          {todaySignificant.length === 0 ? (
            <p style={{ color: 'var(--label-secondary)', fontSize: 14.5 }}>
              Nothing captured yet today. Tap <strong>Listen</strong> or <strong>Capture</strong> in
              the toolbar above to record your first moment.
            </p>
          ) : (
            <div className="moment-stack">
              {todaySignificant.map((m) => {
                const isExpanded = Boolean(expandedIds[m.id]);
                return (
                  <article key={m.id} className="moment-card">
                    <div className="moment-top">
                      <span className="time-pill">{m.timeLabel}</span>
                      <span className={`cat-badge cat-${m.category}`}>{m.category}</span>
                    </div>

                    <h3 className="moment-title">{m.title}</h3>
                    <p className="moment-summary">{m.summary}</p>

                    <div className="moment-footer">
                      {m.speakers.length > 0 && (
                        <span className="meta-chip">{m.speakers.join(' · ')}</span>
                      )}
                      {m.redactions.length > 0 && (
                        <span
                          className="meta-chip"
                          style={{
                            background: 'var(--sys-green-soft)',
                            color: 'var(--sys-green-text)',
                            borderColor: 'transparent',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <ShieldCheck size={13} /> {m.redactions.length} redacted
                        </span>
                      )}
                      {m.syncedTo.map((target) => (
                        <span key={target} className="meta-chip">
                          {target}
                        </span>
                      ))}

                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ marginLeft: 'auto', minHeight: 28, padding: '0 8px' }}
                        onClick={() => toggleExpand(m.id)}
                      >
                        {isExpanded ? (
                          <>
                            Hide <ChevronUp size={14} />
                          </>
                        ) : (
                          <>
                            Transcript <ChevronDown size={14} />
                          </>
                        )}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="transcript-box">
                        <div className="transcript-heading">
                          Local Transcript · {Math.round(m.durationSec / 60) || 1} min
                        </div>
                        {m.rawTranscript}
                        {m.deepBacklogNotes && (
                          <div
                            style={{
                              marginTop: 10,
                              paddingTop: 9,
                              borderTop: '1px solid var(--separator)',
                              fontSize: 12.5,
                              color: 'var(--label-tertiary)',
                            }}
                          >
                            <strong>Deep Backlog:</strong> {m.deepBacklogNotes}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {todayBacklog.length > 0 && (
            <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--separator)' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ width: '100%', justifyContent: 'space-between', borderRadius: 12 }}
                onClick={() => setShowBacklog((b) => !b)}
              >
                <span>
                  Deep Backlog · {todayBacklog.length} filtered background clip
                  {todayBacklog.length > 1 ? 's' : ''}
                </span>
                {showBacklog ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {showBacklog && (
                <div style={{ marginTop: 8 }}>
                  {todayBacklog.map((b) => (
                    <div key={b.id} className="transcript-box" style={{ marginTop: 8 }}>
                      <div className="transcript-heading">
                        {b.timeLabel} · {b.title}
                      </div>
                      <p style={{ margin: '0 0 6px', color: 'var(--label-primary)' }}>{b.summary}</p>
                      <div style={{ fontSize: 12.5 }}>{b.rawTranscript}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Apple Reminders-Style Commitments Card */}
        <aside className="apple-card">
          <div className="section-header">
            <h2 className="title-2" style={{ margin: 0 }}>
              Commitments
            </h2>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--sys-blue)' }}>
              {stats.openCommitments} open
            </span>
          </div>

          <div className="reminder-list">
            {commitments.map((c) => (
              <div key={c.id} className="reminder-row">
                <button
                  id={`commit-check-${c.id}`}
                  type="button"
                  role="checkbox"
                  aria-checked={c.completed}
                  aria-label={`Mark "${c.text}" completed`}
                  className={`reminder-circle ${c.completed ? 'checked' : ''}`}
                  onClick={() => onToggleCommitment(c.id)}
                >
                  {c.completed && <Check size={13} strokeWidth={3} />}
                </button>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className={`reminder-text ${c.completed ? 'done' : ''}`}>{c.text}</div>
                  <div className="reminder-meta" style={{ justifyContent: 'space-between' }}>
                    <span>
                      {c.dueLabel}
                      {c.person ? ` · ${c.person}` : ''}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      {c.sourceMemoryId && (
                        <button
                          type="button"
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            fontSize: 12,
                            fontWeight: 600,
                            color: 'var(--sys-blue)',
                          }}
                          onClick={() => onOpenVault(c.sourceMemoryId)}
                        >
                          Source
                        </button>
                      )}
                      {!c.completed && (
                        <a
                          href={buildGoogleCalendarUrl(c)}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            color: 'var(--label-secondary)',
                            textDecoration: 'none',
                            fontWeight: 500,
                          }}
                          title="Add to Google Calendar"
                        >
                          <CalendarPlus size={13} /> Cal
                        </a>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddCommitment} style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <input
              id="add-commitment-input"
              className="input"
              placeholder="New reminder or promise…"
              value={newCommitment}
              onChange={(e) => setNewCommitment(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-tinted"
              style={{ padding: '0 12px', borderRadius: 12 }}
              aria-label="Add commitment"
            >
              <Plus size={16} />
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
