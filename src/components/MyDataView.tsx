'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Compass,
  Download,
  GitCommitHorizontal,
  Search,
  Send,
  Users,
} from 'lucide-react';
import { triggerBlobDownload } from '@/lib/connectors';
import { computePersonalEvolution } from '@/lib/graph';
import { semanticSearchMemories } from '@/lib/intelligence';
import { MemoryEntry, VaultState } from '@/types/memory';

interface MyDataViewProps {
  vault: VaultState;
  focusedMemoryId: string | null;
  onClearFocus: () => void;
  onDeleteMemory: (id: string) => void;
  onOpenGraph: () => void;
  onOpenApps: () => void;
  onNotify: (msg: string) => void;
}

export function MyDataView({
  vault,
  focusedMemoryId,
  onClearFocus,
  onDeleteMemory,
  onOpenGraph,
  onOpenApps,
  onNotify,
}: MyDataViewProps) {
  const [section, setSection] = useState<'tracking' | 'archive' | 'evolution'>(
    focusedMemoryId ? 'archive' : 'tracking'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(focusedMemoryId);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [dispatching, setDispatching] = useState(false);

  const stats = useMemo(
    () => computePersonalEvolution(vault.memories, vault.commitments),
    [vault.memories, vault.commitments]
  );

  // User data tracking telemetry
  const tracking = useMemo(() => {
    const totalSec = vault.memories.reduce((a, m) => a + (m.durationSec || 0), 0);
    const signalCount = vault.memories.filter((m) => m.category !== 'backlog').length;
    const backlogCount = vault.memories.filter((m) => m.category === 'backlog').length;
    const completedPromises = vault.commitments.filter((c) => c.completed).length;
    const promiseRate =
      vault.commitments.length > 0
        ? Math.round((completedPromises / vault.commitments.length) * 100)
        : 100;

    const categoryBreakdown = [
      {
        label: 'Conversations',
        count: vault.memories.filter((m) => m.category === 'conversation').length,
        color: '#30B0C7',
      },
      {
        label: 'Ideas',
        count: vault.memories.filter((m) => m.category === 'idea').length,
        color: '#FF9500',
      },
      {
        label: 'Decisions',
        count: vault.memories.filter((m) => m.category === 'decision').length,
        color: '#34C759',
      },
      {
        label: 'Reflections',
        count: vault.memories.filter((m) => m.category === 'reflection').length,
        color: '#8E8E93',
      },
      {
        label: 'Goals & Ambitions',
        count: vault.memories.filter((m) => m.category === 'ambition').length,
        color: '#0071E3',
      },
    ];

    return {
      hoursCaptured: (totalSec / 3600).toFixed(1),
      signalRatio:
        vault.memories.length > 0 ? Math.round((signalCount / vault.memories.length) * 100) : 100,
      signalCount,
      backlogCount,
      promiseRate,
      completedPromises,
      categoryBreakdown,
    };
  }, [vault.memories, vault.commitments]);

  const activeSelectedId = focusedMemoryId ?? selectedId ?? vault.memories[0]?.id ?? null;

  const filteredArchive = useMemo(() => {
    if (!searchQuery.trim()) {
      return vault.memories.map((memory) => ({ memory, score: 1 }));
    }
    return semanticSearchMemories(searchQuery, vault.memories, 30);
  }, [vault.memories, searchQuery]);

  const selectedMemory: MemoryEntry | null = useMemo(
    () =>
      vault.memories.find((m) => m.id === activeSelectedId) ??
      filteredArchive[0]?.memory ??
      null,
    [vault.memories, activeSelectedId, filteredArchive]
  );

  const handleDownloadJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      source: 'Recall Personal Data Archive',
      summary: tracking,
      memories: vault.memories,
      commitments: vault.commitments,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    triggerBlobDownload(blob, `recall-my-data-${new Date().toISOString().slice(0, 10)}.json`);
    onNotify('Downloaded your structured database as JSON.');
  };

  const handleDownloadCsv = () => {
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const header = ['Date', 'Time', 'Category', 'Title', 'Summary', 'People', 'Tags'].join(',');
    const rows = vault.memories.map((m) =>
      [
        m.dateKey,
        m.timeLabel,
        m.category,
        escape(m.title),
        escape(m.summary),
        escape(m.speakers.join('; ')),
        escape(m.tags.join('; ')),
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    triggerBlobDownload(blob, `recall-my-data-${new Date().toISOString().slice(0, 10)}.csv`);
    onNotify('Downloaded spreadsheet (CSV) ready for Excel, Sheets, or BI tools.');
  };

  const handleSendToExternalService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webhookUrl.trim()) {
      onNotify('Paste a Zapier, Make, n8n, or custom app URL first.');
      return;
    }
    setDispatching(true);
    try {
      const res = await fetch('/api/tracking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'life_data.export_snapshot',
          sourceApp: 'recall',
          durationSec: vault.memories.reduce((a, m) => a + m.durationSec, 0),
          webhookUrl: webhookUrl.trim(),
          payload: {
            memoriesCount: vault.memories.length,
            openCommitments: vault.commitments.filter((c) => !c.completed).length,
            topThemes: stats.topThemes.slice(0, 5),
            recentMemories: vault.memories.slice(0, 5).map((m) => ({
              date: m.dateKey,
              title: m.title,
              category: m.category,
              summary: m.summary,
            })),
          },
        }),
      });
      const data = await res.json();
      if (data.ok) {
        onNotify(
          data.dispatched
            ? 'Sent your structured data to the connected service!'
            : 'Saved tracking event (external URL did not respond — check endpoint).'
        );
      }
    } catch {
      onNotify('Could not dispatch data right now.');
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="eyebrow">Your Personal Database</p>
          <h1 className="large-title">My Data & Insights</h1>
          <p className="page-lead">
            See everything Recall tracks for you, browse your searchable archive, and send your
            structured life data to any app or service.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={onOpenGraph}>
          View Memory Map <ArrowRight size={15} />
        </button>
      </div>

      {/* Simple 3-Way Apple Segmented Bar */}
      <div className="segmented-bar" role="tablist" aria-label="My Data views">
        <button
          id="mydata-tab-tracking"
          type="button"
          className={`segmented-btn ${section === 'tracking' ? 'active' : ''}`}
          onClick={() => setSection('tracking')}
        >
          Live Tracking
        </button>
        <button
          id="mydata-tab-archive"
          type="button"
          className={`segmented-btn ${section === 'archive' ? 'active' : ''}`}
          onClick={() => setSection('archive')}
        >
          Search Archive ({vault.memories.length})
        </button>
        <button
          id="mydata-tab-evolution"
          type="button"
          className={`segmented-btn ${section === 'evolution' ? 'active' : ''}`}
          onClick={() => setSection('evolution')}
        >
          Life Evolution
        </button>
      </div>

      {/* 1. INFORMATIVE USER TRACKING & DATA PORTABILITY */}
      {section === 'tracking' && (
        <div>
          <section className="hero-summary-card" style={{ padding: '22px 24px' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: 12,
              }}
            >
              <div className="metric-tile">
                <div className="metric-label">Time Remembered</div>
                <div className="metric-num">{tracking.hoursCaptured}h</div>
                <div className="metric-sub">{tracking.signalCount} meaningful moments</div>
              </div>
              <div className="metric-tile">
                <div className="metric-label">Signal Quality</div>
                <div className="metric-num">{tracking.signalRatio}%</div>
                <div className="metric-sub">{tracking.backlogCount} noise clips filtered</div>
              </div>
              <div className="metric-tile">
                <div className="metric-label">People Circle</div>
                <div className="metric-num">{stats.peopleNetwork.length}</div>
                <div className="metric-sub">{stats.totalConnections} mapped connections</div>
              </div>
              <div className="metric-tile">
                <div className="metric-label">Promises Kept</div>
                <div className="metric-num">{tracking.promiseRate}%</div>
                <div className="metric-sub">
                  {tracking.completedPromises} of {vault.commitments.length} completed
                </div>
              </div>
            </div>
          </section>

          <div className="two-col" style={{ marginBottom: 20 }}>
            {/* Visual Breakdown of User-Generated Data */}
            <section className="apple-card">
              <div className="section-header">
                <h2 className="title-2" style={{ margin: 0 }}>
                  What You Generate
                </h2>
                <Activity size={18} style={{ color: 'var(--sys-blue)' }} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                {tracking.categoryBreakdown.map((item) => {
                  const max = Math.max(1, ...tracking.categoryBreakdown.map((x) => x.count));
                  const pct = Math.max(8, Math.round((item.count / max) * 100));
                  return (
                    <div key={item.label}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 13.8,
                          marginBottom: 5,
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{item.label}</span>
                        <span
                          style={{
                            color: 'var(--label-secondary)',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {item.count} saved
                        </span>
                      </div>
                      <div
                        style={{
                          height: 9,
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
                            background: item.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Connect & Send User Data to Any App or Service */}
            <section className="apple-card">
              <div className="section-header">
                <h2 className="title-2" style={{ margin: 0 }}>
                  Use Your Data Anywhere
                </h2>
                <button type="button" className="btn btn-sm btn-tinted" onClick={onOpenApps}>
                  All Apps
                </button>
              </div>
              <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
                Download your personal dataset in one click, or pipe live updates straight into
                Zapier, Make, n8n, Sheets, or any AI workflow.
              </p>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
                <button
                  id="export-json-btn"
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={handleDownloadJson}
                >
                  <Download size={14} /> Download JSON
                </button>
                <button
                  id="export-csv-btn"
                  type="button"
                  className="btn btn-sm"
                  onClick={handleDownloadCsv}
                >
                  <Download size={14} /> Spreadsheet (CSV)
                </button>
              </div>

              <form
                onSubmit={handleSendToExternalService}
                style={{ paddingTop: 14, borderTop: '1px solid var(--separator)' }}
              >
                <label className="field-label" htmlFor="external-service-url">
                  Send to Any Connected App or Service
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="external-service-url"
                    className="input"
                    placeholder="https://hooks.zapier.com/... or custom endpoint"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="btn btn-sm btn-tinted"
                    disabled={dispatching}
                  >
                    <Send size={13} /> {dispatching ? 'Sending…' : 'Send'}
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* People You Connect With Most */}
          <section className="apple-card">
            <div className="section-header">
              <h2 className="title-2" style={{ margin: 0 }}>
                People in Your Circle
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
                      <span>{p.interactions} recorded moments</span>
                      <span>· Last talked {p.latestDate}</span>
                      {p.openCommitments > 0 && (
                        <span style={{ color: 'var(--sys-blue)', fontWeight: 600 }}>
                          · {p.openCommitments} open promise
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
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
        </div>
      )}

      {/* 2. SEARCHABLE PERSONAL ARCHIVE */}
      {section === 'archive' && (
        <div>
          <div style={{ position: 'relative', marginBottom: 16 }}>
            <Search
              size={17}
              style={{
                position: 'absolute',
                left: 15,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--label-tertiary)',
              }}
            />
            <input
              id="vault-semantic-search"
              className="input"
              style={{
                paddingLeft: 42,
                height: 44,
                borderRadius: 14,
                background: 'var(--bg-elevated)',
                boxShadow: 'var(--shadow-card)',
              }}
              placeholder="Search anything you ever discussed — e.g. 'API pricing', 'minimalist interiors'…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="split-main">
            <section className="apple-card" style={{ padding: '12px 14px' }}>
              {filteredArchive.map(({ memory }) => {
                const isSelected = selectedMemory?.id === memory.id;
                return (
                  <button
                    key={memory.id}
                    type="button"
                    className={`vault-row ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      onClearFocus();
                      setSelectedId(memory.id);
                    }}
                  >
                    <div className="moment-top" style={{ marginBottom: 4 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--label-tertiary)' }}>
                        {memory.dateKey} · {memory.timeLabel}
                      </span>
                      <span className={`cat-badge cat-${memory.category}`}>{memory.category}</span>
                    </div>
                    <div style={{ fontWeight: 650, fontSize: 15, marginBottom: 3 }}>
                      {memory.title}
                    </div>
                    <div
                      style={{
                        fontSize: 13.5,
                        color: 'var(--label-secondary)',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {memory.summary}
                    </div>
                  </button>
                );
              })}
            </section>

            <aside className="apple-card">
              {selectedMemory ? (
                <div>
                  <div className="moment-top" style={{ marginBottom: 10 }}>
                    <span className={`cat-badge cat-${selectedMemory.category}`}>
                      {selectedMemory.category}
                    </span>
                    <span className="time-pill">
                      {selectedMemory.dateKey} · {selectedMemory.timeLabel}
                    </span>
                  </div>
                  <h2 className="title-2" style={{ marginBottom: 8 }}>
                    {selectedMemory.title}
                  </h2>
                  <p style={{ fontSize: 14.5, color: 'var(--label-secondary)', marginTop: 0 }}>
                    {selectedMemory.summary}
                  </p>
                  <div className="transcript-box">
                    <div className="transcript-heading">Full Record</div>
                    {selectedMemory.rawTranscript}
                  </div>
                  <div style={{ marginTop: 14 }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => {
                        onDeleteMemory(selectedMemory.id);
                        setSelectedId(null);
                      }}
                    >
                      Delete Memory
                    </button>
                  </div>
                </div>
              ) : (
                <p style={{ color: 'var(--label-secondary)' }}>Select a memory to read it.</p>
              )}
            </aside>
          </div>
        </div>
      )}

      {/* 3. LIFE EVOLUTION & DIGITAL AUTOBIOGRAPHY */}
      {section === 'evolution' && (
        <div className="two-col">
          <section className="apple-card">
            <div className="section-header">
              <h2 className="title-2" style={{ margin: 0 }}>
                How Your Thinking Evolved
              </h2>
              <GitCommitHorizontal size={18} style={{ color: 'var(--sys-blue)' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {stats.philosophyShifts.map((shift, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: 15,
                    borderRadius: 16,
                    background: 'var(--bg-fill-tertiary)',
                  }}
                >
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: 'var(--sys-blue)',
                      textTransform: 'uppercase',
                      marginBottom: 6,
                    }}
                  >
                    {shift.earlier.dateKey.slice(0, 4)} → {shift.later.dateKey.slice(0, 4)}
                  </div>
                  <div style={{ fontSize: 13.8, marginBottom: 6 }}>
                    <strong>Then:</strong> {shift.earlier.title}
                  </div>
                  <div style={{ fontSize: 13.8 }}>
                    <strong>Now:</strong> {shift.later.title}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="apple-card">
            <div className="section-header">
              <h2 className="title-2" style={{ margin: 0 }}>
                Enduring Goals
              </h2>
              <Compass size={18} style={{ color: 'var(--sys-orange)' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {stats.consistentAmbitions.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="vault-row"
                  style={{ background: 'var(--bg-fill-tertiary)', marginBottom: 0 }}
                  onClick={() => {
                    setSelectedId(m.id);
                    setSection('archive');
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--sys-blue)' }}>
                    {m.dateKey}
                  </div>
                  <div style={{ fontWeight: 650, fontSize: 14.5, margin: '3px 0' }}>{m.title}</div>
                  <div style={{ fontSize: 13.2, color: 'var(--label-secondary)' }}>{m.summary}</div>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
