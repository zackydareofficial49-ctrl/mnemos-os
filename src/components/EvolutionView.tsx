'use client';

import React, { useMemo } from 'react';
import { ArrowRight, BookOpen, Compass, GitCommitHorizontal, Users } from 'lucide-react';
import { computePersonalEvolution } from '@/lib/graph';
import { CommitmentItem, MemoryEntry } from '@/types/memory';

interface EvolutionViewProps {
  memories: MemoryEntry[];
  commitments: CommitmentItem[];
  onOpenMemory: (memoryId: string) => void;
  onOpenGraph: () => void;
}

export function EvolutionView({
  memories,
  commitments,
  onOpenMemory,
  onOpenGraph,
}: EvolutionViewProps) {
  const stats = useMemo(
    () => computePersonalEvolution(memories, commitments),
    [memories, commitments]
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="eyebrow">Digital Autobiography & Personal Analytics</p>
          <h1 className="large-title">Life & Evolution</h1>
          <p className="page-lead">
            A living archive of who you were, who you are, and who you are becoming — tracking how
            your beliefs, relationships, and enduring ambitions evolve over time.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={onOpenGraph}>
          Explore Knowledge Graph <ArrowRight size={15} />
        </button>
      </div>

      {/* Longitudinal Summary Strip */}
      <section className="hero-summary-card" style={{ padding: '20px 24px' }}>
        <div className="hero-metrics-grid" style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
          <div className="metric-tile">
            <div className="metric-label">Knowledge Nodes</div>
            <div className="metric-num">{stats.totalNodes}</div>
            <div className="metric-sub">{stats.totalConnections} mapped relationships</div>
          </div>
          <div className="metric-tile">
            <div className="metric-label">Life Chapters</div>
            <div className="metric-num">{stats.chapters.length}</div>
            <div className="metric-sub">Chronological autobiography</div>
          </div>
          <div className="metric-tile">
            <div className="metric-label">People Network</div>
            <div className="metric-num">{stats.peopleNetwork.length}</div>
            <div className="metric-sub">Connected across experiences</div>
          </div>
        </div>
      </section>

      {/* Philosophy Shifts & Enduring Ambitions */}
      <div className="two-col" style={{ marginBottom: 20 }}>
        <section className="apple-card">
          <div className="section-header">
            <h2 className="title-2" style={{ margin: 0 }}>
              How Your Thinking Evolved
            </h2>
            <GitCommitHorizontal size={18} style={{ color: 'var(--sys-blue)' }} />
          </div>

          {stats.philosophyShifts.length === 0 ? (
            <p style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
              As your archive spans months and years, Recall highlights where earlier beliefs
              evolved into new convictions.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {stats.philosophyShifts.map((shift, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: 15,
                    borderRadius: 16,
                    background: 'var(--bg-fill-tertiary)',
                    border: '1px solid var(--separator)',
                  }}
                >
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      color: 'var(--sys-blue)',
                      marginBottom: 8,
                    }}
                  >
                    #{shift.theme} · {shift.earlier.dateKey.slice(0, 4)} →{' '}
                    {shift.later.dateKey.slice(0, 4)}
                  </div>
                  <div style={{ fontSize: 13.5, color: 'var(--label-secondary)', marginBottom: 8 }}>
                    <strong style={{ color: 'var(--label-primary)' }}>Earlier:</strong>{' '}
                    {shift.earlier.title}
                  </div>
                  <div style={{ fontSize: 13.5, color: 'var(--label-secondary)', marginBottom: 10 }}>
                    <strong style={{ color: 'var(--label-primary)' }}>Now:</strong>{' '}
                    {shift.later.title}
                  </div>
                  <div style={{ display: 'flex', gap: 12 }}>
                    <button
                      type="button"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        fontSize: 12.5,
                        fontWeight: 600,
                        color: 'var(--sys-blue)',
                      }}
                      onClick={() => onOpenMemory(shift.earlier.id)}
                    >
                      Read {shift.earlier.dateKey.slice(0, 4)} note
                    </button>
                    <button
                      type="button"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        fontSize: 12.5,
                        fontWeight: 600,
                        color: 'var(--sys-blue)',
                      }}
                      onClick={() => onOpenMemory(shift.later.id)}
                    >
                      Read {shift.later.dateKey.slice(0, 4)} update
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="apple-card">
          <div className="section-header">
            <h2 className="title-2" style={{ margin: 0 }}>
              Enduring Ambitions
            </h2>
            <Compass size={18} style={{ color: 'var(--sys-orange)' }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            {stats.consistentAmbitions.map((m) => (
              <button
                key={m.id}
                type="button"
                className="vault-row"
                style={{ background: 'var(--bg-fill-tertiary)', marginBottom: 0 }}
                onClick={() => onOpenMemory(m.id)}
              >
                <div className="moment-top" style={{ marginBottom: 5 }}>
                  <span className="time-pill">{m.dateKey}</span>
                  <span className="cat-badge cat-commitment">{m.chapter ?? 'Ambition'}</span>
                </div>
                <div style={{ fontWeight: 650, fontSize: 14.5, marginBottom: 4 }}>{m.title}</div>
                <div style={{ fontSize: 13.5, color: 'var(--label-secondary)' }}>{m.summary}</div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* People Constellation & Recurring Themes */}
      <div className="two-col" style={{ marginBottom: 20 }}>
        <section className="apple-card">
          <div className="section-header">
            <h2 className="title-2" style={{ margin: 0 }}>
              People Constellation
            </h2>
            <Users size={18} style={{ color: 'var(--sys-teal-text)' }} />
          </div>

          <div className="reminder-list">
            {stats.peopleNetwork.map((p) => (
              <div
                key={p.name}
                className="reminder-row"
                style={{ alignItems: 'center', justifyContent: 'space-between' }}
              >
                <div>
                  <div style={{ fontWeight: 650, fontSize: 15 }}>{p.name}</div>
                  <div className="reminder-meta">
                    <span>
                      {p.interactions} shared {p.interactions === 1 ? 'moment' : 'moments'}
                    </span>
                    <span>· Last {p.latestDate}</span>
                    {p.openCommitments > 0 && (
                      <span style={{ color: 'var(--sys-blue)', fontWeight: 600 }}>
                        · {p.openCommitments} open promise
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {p.topics.map((t) => (
                    <span key={t} className="meta-chip">
                      #{t}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="apple-card">
          <div className="section-header">
            <h2 className="title-2" style={{ margin: 0 }}>
              Recurring Life Themes
            </h2>
            <BookOpen size={18} style={{ color: 'var(--sys-green-text)' }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {stats.topThemes.map((t) => {
              const maxCount = stats.topThemes[0]?.count || 1;
              const pct = Math.round((t.count / maxCount) * 100);
              return (
                <div key={t.tag}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 13.5,
                      marginBottom: 5,
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>#{t.tag}</span>
                    <span style={{ color: 'var(--label-tertiary)', fontVariantNumeric: 'tabular-nums' }}>
                      {t.count} memories · {t.earliest.slice(0, 4)}–{t.latest.slice(0, 4)}
                    </span>
                  </div>
                  <div
                    style={{
                      height: 7,
                      borderRadius: 999,
                      background: 'var(--bg-fill-secondary)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: 'var(--sys-blue)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Digital Autobiography Chapters */}
      <section className="apple-card">
        <div className="section-header">
          <h2 className="title-2" style={{ margin: 0 }}>
            Digital Autobiography
          </h2>
          <span style={{ fontSize: 13, color: 'var(--label-tertiary)' }}>
            Chronological chapters of your life archive
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {stats.chapters.map((chapter) => (
            <div key={chapter.name}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  marginBottom: 10,
                }}
              >
                <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  {chapter.name}
                </h3>
                <span style={{ fontSize: 12.5, color: 'var(--label-tertiary)' }}>
                  {chapter.dateRange} · {chapter.count} entries
                </span>
              </div>

              <div className="moment-stack">
                {chapter.memories.slice(0, 4).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="moment-card"
                    style={{ textAlign: 'left', width: '100%' }}
                    onClick={() => onOpenMemory(m.id)}
                  >
                    <div className="moment-top">
                      <span className="time-pill">
                        {m.dateKey} · {m.timeLabel}
                      </span>
                      <span className={`cat-badge cat-${m.category}`}>{m.category}</span>
                    </div>
                    <div className="moment-title">{m.title}</div>
                    <div className="moment-summary" style={{ marginBottom: 0 }}>
                      {m.summary}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
