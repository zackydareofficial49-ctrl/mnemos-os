'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Layers,
  Network,
  Plus,
  Share2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  buildGoogleCalendarUrl,
  formatForGoogleKeep,
  generateObsidianDailyNote,
} from '@/lib/connectors';
import { buildKnowledgeGraph, computePersonalEvolution } from '@/lib/graph';
import { CommitmentItem, DecisionCapsule, MemoryEntry } from '@/types/memory';

interface TodayViewProps {
  memories: MemoryEntry[];
  commitments: CommitmentItem[];
  capsules: DecisionCapsule[];
  onToggleCommitment: (id: string) => void;
  onAddCommitment: (text: string, dueLabel?: string) => void;
  onOpenPersonBrief: (name: string) => void;
  onShareMemory: (memory: MemoryEntry) => void;
  onOpenGraph: () => void;
  onOpenData: (tab?: 'tracking' | 'capsules' | 'mirror' | 'archive') => void;
  onOpenApps: () => void;
  onOpenVault: (focusMemoryId?: string) => void;
  onNotify: (msg: string) => void;
}

export function TodayView({
  memories,
  commitments,
  capsules,
  onToggleCommitment,
  onAddCommitment,
  onOpenPersonBrief,
  onShareMemory,
  onOpenGraph,
  onOpenData,
  onOpenApps,
  onOpenVault,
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

  const graphStats = useMemo(() => buildKnowledgeGraph(memories), [memories]);
  const people = useMemo(
    () => computePersonalEvolution(memories, commitments).peopleNetwork,
    [memories, commitments]
  );

  const readyCapsule = useMemo(
    () => capsules.find((c) => c.status === 'ready'),
    [capsules]
  );

  const totalHours = useMemo(() => {
    const secs = memories.reduce((sum, m) => sum + (m.durationSec || 0), 0);
    return (secs / 3600).toFixed(1);
  }, [memories]);

  const openCount = commitments.filter((c) => !c.completed).length;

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
    await navigator.clipboard.writeText(formatForGoogleKeep(todayKey, memories, commitments));
    onNotify('Daily summary copied for Google Keep.');
  };

  const copyForObsidian = async () => {
    await navigator.clipboard.writeText(
      generateObsidianDailyNote(todayKey, memories, commitments, true)
    );
    onNotify('Daily note copied for Obsidian.');
  };

  return (
    <div>
      {/* Clean Selling-Point Hero Showcase */}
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
            <h1 className="large-title">Never forget what matters.</h1>
            <p className="page-lead">
              Recall quietly turns your daily conversations and ideas into a private, searchable
              memory you can connect to any app.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              id="evening-recap-btn"
              type="button"
              className="btn btn-tinted"
              onClick={() => setShowEveningRecap((v) => !v)}
            >
              <Sparkles size={15} />
              {showEveningRecap ? 'Hide Summary' : 'Daily Summary'}
            </button>
            <button
              id="explore-graph-hero-btn"
              type="button"
              className="btn btn-primary"
              onClick={onOpenGraph}
            >
              Memory Map
              <ArrowRight size={15} />
            </button>
          </div>
        </div>

        <div className="hero-metrics-grid">
          <button
            type="button"
            className="metric-tile"
            style={{ textAlign: 'left', border: '1px solid transparent', cursor: 'pointer' }}
            onClick={() => onOpenData('tracking')}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 6,
              }}
            >
              <span className="metric-label" style={{ marginBottom: 0 }}>
                Life Tracked
              </span>
              <Layers size={15} style={{ color: 'var(--sys-blue)' }} />
            </div>
            <div className="metric-num">{memories.length}</div>
            <div className="metric-sub">
              {totalHours} hrs remembered · {openCount} open promises
            </div>
          </button>

          <button
            type="button"
            className="metric-tile"
            style={{ textAlign: 'left', border: '1px solid transparent', cursor: 'pointer' }}
            onClick={onOpenGraph}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 6,
              }}
            >
              <span className="metric-label" style={{ marginBottom: 0 }}>
                Connected Map
              </span>
              <Network size={15} style={{ color: 'var(--sys-orange)' }} />
            </div>
            <div className="metric-num">{graphStats.nodes.length}</div>
            <div className="metric-sub">
              {graphStats.edges.length} links across people & ideas
            </div>
          </button>

          <button
            type="button"
            className="metric-tile"
            style={{ textAlign: 'left', border: '1px solid transparent', cursor: 'pointer' }}
            onClick={onOpenApps}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 6,
              }}
            >
              <span className="metric-label" style={{ marginBottom: 0 }}>
                Private & Portable
              </span>
              <ShieldCheck size={15} style={{ color: 'var(--sys-green-text)' }} />
            </div>
            <div className="metric-num" style={{ fontSize: 24, paddingTop: 4 }}>
              You Own It
            </div>
            <div className="metric-sub">Syncs to Obsidian, Keep, Notion & AI</div>
          </button>
        </div>

        {/* Pre-Meeting People Briefs Strip */}
        {people.length > 0 && (
          <div
            style={{
              marginTop: 18,
              paddingTop: 16,
              borderTop: '1px solid var(--separator)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--label-secondary)' }}>
              Quick People Briefs:
            </span>
            {people.map((p) => (
              <button
                key={p.name}
                id={`person-brief-chip-${p.name.toLowerCase()}`}
                type="button"
                className="btn btn-sm"
                style={{ minHeight: 32, padding: '0 12px' }}
                onClick={() => onOpenPersonBrief(p.name)}
              >
                <span
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    background: 'var(--sys-blue-soft)',
                    color: 'var(--sys-blue)',
                    fontSize: 10.5,
                    fontWeight: 700,
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {p.name[0]}
                </span>
                {p.name}
                {p.openCommitments > 0 && (
                  <span style={{ color: 'var(--sys-blue)', fontSize: 11.5 }}>
                    · {p.openCommitments}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Decision Time Capsule Ready Banner */}
      {readyCapsule && (
        <section
          className="apple-card"
          style={{
            marginBottom: 20,
            padding: '16px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            flexWrap: 'wrap',
            borderColor: 'color-mix(in srgb, var(--sys-orange) 35%, transparent)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                background: 'var(--sys-orange-soft)',
                color: 'var(--sys-orange-text)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <Clock size={18} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--sys-orange-text)' }}>
                DECISION TIME CAPSULE READY TO UNSEAL
              </div>
              <div style={{ fontWeight: 650, fontSize: 15 }}>
                “{readyCapsule.title}” — Did this decision play out the way you hoped?
              </div>
            </div>
          </div>
          <button
            id="unseal-capsule-banner-btn"
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => onOpenData('capsules')}
          >
            Review Outcome
          </button>
        </section>
      )}

      {showEveningRecap && (
        <section className="apple-card" style={{ marginBottom: 20 }}>
          <div className="section-header">
            <div>
              <h2 className="title-2" style={{ margin: 0 }}>
                Tonight’s Summary
              </h2>
              <p style={{ margin: '3px 0 0', fontSize: 13.5, color: 'var(--label-secondary)' }}>
                Copy or send directly to your favorite notes app.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={copyForObsidian}>
                <Copy size={13} /> Obsidian
              </button>
              <button type="button" className="btn btn-sm" onClick={copyForKeep}>
                <Copy size={13} /> Google Keep
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={onOpenApps}>
                Connect Apps
              </button>
            </div>
          </div>
          <div className="code-surface" style={{ whiteSpace: 'pre-wrap' }}>
            {formatForGoogleKeep(todayKey, memories, commitments)}
          </div>
        </section>
      )}

      {/* Main Split: Today's Highlights + Promises to Keep */}
      <div className="split-main">
        <section className="apple-card">
          <div className="section-header">
            <h2 className="title-2" style={{ margin: 0 }}>
              Today’s highlights
            </h2>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--label-tertiary)' }}>
              {todaySignificant.length} key moments
            </span>
          </div>

          {todaySignificant.length === 0 ? (
            <p style={{ color: 'var(--label-secondary)', fontSize: 14.5 }}>
              Nothing captured yet today. Tap <strong>Listen</strong> or <strong>Capture</strong>{' '}
              above to remember a conversation or thought.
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
                      {m.speakers.map((sp) =>
                        sp.toLowerCase() === 'you' ? (
                          <span key={sp} className="meta-chip">
                            {sp}
                          </span>
                        ) : (
                          <button
                            key={sp}
                            type="button"
                            className="meta-chip"
                            style={{ color: 'var(--sys-blue)', fontWeight: 600 }}
                            onClick={() => onOpenPersonBrief(sp)}
                            title={`Open pre-meeting brief for ${sp}`}
                          >
                            {sp}
                          </button>
                        )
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
                          <ShieldCheck size={13} /> Private details hidden
                        </span>
                      )}

                      <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ minHeight: 28, padding: '0 8px' }}
                          onClick={() => onShareMemory(m)}
                          title="Share mutual takeaway card"
                        >
                          <Share2 size={13} /> Share
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ minHeight: 28, padding: '0 8px' }}
                          onClick={() => toggleExpand(m.id)}
                        >
                          {isExpanded ? (
                            <>
                              Less <ChevronUp size={14} />
                            </>
                          ) : (
                            <>
                              Details <ChevronDown size={14} />
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="transcript-box">
                        <div className="transcript-heading">
                          Full Conversation · {Math.round(m.durationSec / 60) || 1} min
                        </div>
                        {m.rawTranscript}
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
                  Background audio filtered out ({todayBacklog.length} clip
                  {todayBacklog.length > 1 ? 's' : ''})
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

        {/* Promises to Keep */}
        <aside className="apple-card">
          <div className="section-header">
            <h2 className="title-2" style={{ margin: 0 }}>
              Promises to keep
            </h2>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--sys-blue)' }}>
              {openCount} open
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
                          title="Add to Calendar"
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
              placeholder="Add a reminder or promise…"
              value={newCommitment}
              onChange={(e) => setNewCommitment(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-tinted"
              style={{ padding: '0 12px', borderRadius: 12 }}
              aria-label="Add reminder"
            >
              <Plus size={16} />
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
