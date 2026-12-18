'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Clock,
  Download,
  Flame,
  Lightbulb,
  Plus,
  Search,
  Send,
  Share2,
  Users,
} from 'lucide-react';
import { triggerBlobDownload } from '@/lib/connectors';
import { computePersonalEvolution } from '@/lib/graph';
import { semanticSearchMemories } from '@/lib/intelligence';
import { computeEnergyAndBlindSpots } from '@/lib/signatureFeatures';
import { DecisionCapsule, MemoryEntry, VaultState } from '@/types/memory';

interface MyDataViewProps {
  vault: VaultState;
  capsules: DecisionCapsule[];
  initialSection?: 'tracking' | 'capsules' | 'mirror' | 'archive';
  focusedMemoryId: string | null;
  onClearFocus: () => void;
  onDeleteMemory: (id: string) => void;
  onReviewCapsule: (
    id: string,
    outcome: 'worked' | 'mixed' | 'changed_mind',
    reflectionNote: string
  ) => void;
  onAddCapsule: (title: string, expectedOutcome: string, horizonDays: 30 | 90 | 365) => void;
  onReviveGhostIdea: (memory: MemoryEntry) => void;
  onOpenPersonBrief: (name: string) => void;
  onShareMemory: (memory: MemoryEntry) => void;
  onOpenGraph: () => void;
  onOpenApps: () => void;
  onNotify: (msg: string) => void;
}

export function MyDataView({
  vault,
  capsules,
  initialSection = 'tracking',
  focusedMemoryId,
  onClearFocus,
  onDeleteMemory,
  onReviewCapsule,
  onAddCapsule,
  onReviveGhostIdea,
  onOpenPersonBrief,
  onShareMemory,
  onOpenGraph,
  onOpenApps,
  onNotify,
}: MyDataViewProps) {
  const [section, setSection] = useState<'tracking' | 'capsules' | 'mirror' | 'archive'>(
    focusedMemoryId ? 'archive' : initialSection
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(focusedMemoryId);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [dispatching, setDispatching] = useState(false);

  // Capsule review & new capsule form state
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [capTitle, setCapTitle] = useState('');
  const [capExpect, setCapExpect] = useState('');
  const [capHorizon, setCapHorizon] = useState<30 | 90 | 365>(30);

  const stats = useMemo(
    () => computePersonalEvolution(vault.memories, vault.commitments),
    [vault.memories, vault.commitments]
  );

  const mirror = useMemo(
    () => computeEnergyAndBlindSpots(vault.memories, vault.commitments),
    [vault.memories, vault.commitments]
  );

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
      decisionCapsules: capsules,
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
          },
        }),
      });
      const data = await res.json();
      if (data.ok) {
        onNotify(
          data.dispatched
            ? 'Sent your structured data to the connected service!'
            : 'Saved tracking event (external URL did not respond).'
        );
      }
    } catch {
      onNotify('Could not dispatch data right now.');
    } finally {
      setDispatching(false);
    }
  };

  const handleSealCapsule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!capTitle.trim() || !capExpect.trim()) return;
    onAddCapsule(capTitle.trim(), capExpect.trim(), capHorizon);
    setCapTitle('');
    setCapExpect('');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="eyebrow">Your Living Personal Database</p>
          <h1 className="large-title">My Data & Insights</h1>
          <p className="page-lead">
            Track what you capture, unseal past decision capsules, see what energizes or drains
            you, and export your data anywhere.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={onOpenGraph}>
          Memory Map <ArrowRight size={15} />
        </button>
      </div>

      {/* 4 Clean Apple Segmented Tabs */}
      <div className="segmented-bar" role="tablist" aria-label="My Data sections">
        <button
          id="mydata-tab-tracking"
          type="button"
          className={`segmented-btn ${section === 'tracking' ? 'active' : ''}`}
          onClick={() => setSection('tracking')}
        >
          Live Tracking
        </button>
        <button
          id="mydata-tab-capsules"
          type="button"
          className={`segmented-btn ${section === 'capsules' ? 'active' : ''}`}
          onClick={() => setSection('capsules')}
        >
          Time Capsules ({capsules.length})
        </button>
        <button
          id="mydata-tab-mirror"
          type="button"
          className={`segmented-btn ${section === 'mirror' ? 'active' : ''}`}
          onClick={() => setSection('mirror')}
        >
          Energy & Mirror
        </button>
        <button
          id="mydata-tab-archive"
          type="button"
          className={`segmented-btn ${section === 'archive' ? 'active' : ''}`}
          onClick={() => setSection('archive')}
        >
          Archive ({vault.memories.length})
        </button>
      </div>

      {/* 1. LIVE TRACKING & PORTABLE DATA PIPELINE */}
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
                    <button
                      type="button"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        fontWeight: 650,
                        fontSize: 15,
                        color: 'var(--sys-blue)',
                      }}
                      onClick={() => onOpenPersonBrief(p.name)}
                    >
                      {p.name} →
                    </button>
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

      {/* 2. DECISION TIME CAPSULES & OUTCOME TRACKING */}
      {section === 'capsules' && (
        <div className="split-main">
          <section className="apple-card">
            <div className="section-header">
              <h2 className="title-2" style={{ margin: 0 }}>
                Your Decision Track Record
              </h2>
              <Clock size={18} style={{ color: 'var(--sys-orange)' }} />
            </div>

            <div className="moment-stack">
              {capsules.map((cap) => (
                <div key={cap.id} className="moment-card">
                  <div className="moment-top">
                    <span className="time-pill">
                      Sealed {cap.sealedAt} · {cap.horizonDays}d check-in
                    </span>
                    <span
                      className={`cat-badge ${
                        cap.status === 'ready'
                          ? 'cat-idea'
                          : cap.status === 'reviewed'
                          ? 'cat-decision'
                          : 'cat-commitment'
                      }`}
                    >
                      {cap.status === 'ready'
                        ? 'Ready to Unseal'
                        : cap.status === 'reviewed'
                        ? cap.actualOutcome === 'worked'
                          ? 'Worked Out'
                          : cap.actualOutcome === 'mixed'
                          ? 'Mixed'
                          : 'Changed Mind'
                        : `Unlocks ${cap.unlockAt}`}
                    </span>
                  </div>

                  <h3 className="moment-title">{cap.title}</h3>
                  <p className="moment-summary" style={{ marginBottom: 6 }}>
                    <strong>Expected:</strong> {cap.expectedOutcome}
                  </p>

                  {cap.status === 'ready' && (
                    <div
                      style={{
                        marginTop: 12,
                        paddingTop: 12,
                        borderTop: '1px solid var(--separator)',
                        display: 'grid',
                        gap: 10,
                      }}
                    >
                      <input
                        className="input"
                        placeholder="Quick note: What actually happened?"
                        value={reviewNotes[cap.id] || ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({ ...prev, [cap.id]: e.target.value }))
                        }
                      />
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          id={`capsule-worked-${cap.id}`}
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            onReviewCapsule(
                              cap.id,
                              'worked',
                              reviewNotes[cap.id] || 'Played out as hoped.'
                            )
                          }
                        >
                          Worked Out
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            onReviewCapsule(
                              cap.id,
                              'mixed',
                              reviewNotes[cap.id] || 'Mixed results — worth adjusting.'
                            )
                          }
                        >
                          Mixed Results
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() =>
                            onReviewCapsule(
                              cap.id,
                              'changed_mind',
                              reviewNotes[cap.id] || 'Pivoted to a better direction.'
                            )
                          }
                        >
                          Changed Mind
                        </button>
                      </div>
                    </div>
                  )}

                  {cap.status === 'reviewed' && cap.reflectionNote && (
                    <div className="transcript-box" style={{ marginTop: 10 }}>
                      <div className="transcript-heading">Outcome Reflection</div>
                      {cap.reflectionNote}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <aside className="apple-card">
            <h2 className="title-2">Seal a New Capsule</h2>
            <p style={{ fontSize: 13.8, color: 'var(--label-secondary)', marginTop: 0 }}>
              Record a bet or life decision today. Recall will bring it back at your chosen check-in
              so you learn where your judgment shines.
            </p>
            <form onSubmit={handleSealCapsule} style={{ display: 'grid', gap: 11 }}>
              <div>
                <label className="field-label" htmlFor="cap-title">
                  Decision or Bet
                </label>
                <input
                  id="cap-title"
                  className="input"
                  placeholder="e.g., Launch Recall Pro in Q1"
                  value={capTitle}
                  onChange={(e) => setCapTitle(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label" htmlFor="cap-expect">
                  What do you expect to happen?
                </label>
                <textarea
                  id="cap-expect"
                  className="textarea"
                  rows={3}
                  placeholder="Write your hypothesis honestly…"
                  value={capExpect}
                  onChange={(e) => setCapExpect(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label" htmlFor="cap-horizon">
                  Revisit In
                </label>
                <select
                  id="cap-horizon"
                  className="select"
                  value={capHorizon}
                  onChange={(e) => setCapHorizon(Number(e.target.value) as 30 | 90 | 365)}
                >
                  <option value={30}>30 Days</option>
                  <option value={90}>90 Days</option>
                  <option value={365}>1 Year</option>
                </select>
              </div>
              <button id="seal-capsule-btn" type="submit" className="btn btn-primary">
                <Plus size={15} /> Seal Time Capsule
              </button>
            </form>
          </aside>
        </div>
      )}

      {/* 3. THE ENERGY & BLIND-SPOT MIRROR */}
      {section === 'mirror' && (
        <div>
          <div className="two-col" style={{ marginBottom: 20 }}>
            {/* Energy Map */}
            <section className="apple-card">
              <div className="section-header">
                <h2 className="title-2" style={{ margin: 0 }}>
                  Energy Map
                </h2>
                <Flame size={18} style={{ color: 'var(--sys-green-text)' }} />
              </div>
              <p style={{ fontSize: 13.8, color: 'var(--label-secondary)', marginTop: 0 }}>
                Which people and topics consistently leave you energized vs. drained over time.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                {mirror.energyMap.map((item) => {
                  const isPositive = item.score >= 0;
                  const barPct = Math.max(14, Math.min(100, Math.abs(item.score)));
                  return (
                    <div key={`${item.kind}-${item.label}`}>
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
                            fontWeight: 600,
                            fontSize: 12.5,
                            color: isPositive ? 'var(--sys-green-text)' : 'var(--sys-red)',
                          }}
                        >
                          {item.toneLabel} · {item.count}×
                        </span>
                      </div>
                      <div
                        style={{
                          height: 8,
                          borderRadius: 999,
                          background: 'var(--bg-fill-secondary)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${barPct}%`,
                            height: '100%',
                            borderRadius: 999,
                            background: isPositive ? 'var(--sys-green)' : 'var(--sys-red)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Value-vs-Action Drift */}
            <section className="apple-card">
              <div className="section-header">
                <h2 className="title-2" style={{ margin: 0 }}>
                  Blind-Spot Mirror
                </h2>
                <AlertTriangle size={18} style={{ color: 'var(--sys-orange)' }} />
              </div>
              <p style={{ fontSize: 13.8, color: 'var(--label-secondary)', marginTop: 0 }}>
                Honest comparison between your stated priorities and your recorded daily actions.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {mirror.valueDrifts.map((drift, i) => (
                  <div
                    key={i}
                    style={{
                      padding: 15,
                      borderRadius: 16,
                      background: 'var(--bg-fill-tertiary)',
                      border: '1px solid var(--separator)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 12,
                        fontWeight: 700,
                        color: 'var(--sys-orange-text)',
                        marginBottom: 6,
                      }}
                    >
                      <span>VALUE-VS-ACTION DRIFT</span>
                      <span>{drift.alignmentPct}% aligned</span>
                    </div>
                    <div style={{ fontSize: 13.8, marginBottom: 5 }}>
                      <strong>You stated:</strong> {drift.statedGoal}
                    </div>
                    <div style={{ fontSize: 13.5, color: 'var(--label-secondary)' }}>
                      <strong>What happened:</strong> {drift.observedReality}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Ghost Ideas — Forgotten Sparks */}
          <section className="apple-card">
            <div className="section-header">
              <h2 className="title-2" style={{ margin: 0 }}>
                Ghost Ideas (Exciting Sparks Left Unacted)
              </h2>
              <Lightbulb size={18} style={{ color: 'var(--sys-orange)' }} />
            </div>

            {mirror.ghostIdeas.length === 0 ? (
              <p style={{ fontSize: 14, color: 'var(--label-secondary)' }}>
                All your recorded ideas have active follow-ups!
              </p>
            ) : (
              <div className="moment-stack">
                {mirror.ghostIdeas.map((idea) => (
                  <div
                    key={idea.id}
                    className="moment-card"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 14,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--label-tertiary)' }}>
                        Spotted {idea.dateKey}
                      </div>
                      <div style={{ fontWeight: 650, fontSize: 15, margin: '3px 0' }}>
                        {idea.title}
                      </div>
                      <div style={{ fontSize: 13.5, color: 'var(--label-secondary)' }}>
                        {idea.summary}
                      </div>
                    </div>
                    <button
                      id={`revive-ghost-${idea.id}`}
                      type="button"
                      className="btn btn-sm btn-tinted"
                      onClick={() => onReviveGhostIdea(idea)}
                    >
                      Revive as Promise
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 4. SEARCHABLE ARCHIVE */}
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
                  <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-tinted"
                      onClick={() => onShareMemory(selectedMemory)}
                    >
                      <Share2 size={13} /> Share Takeaway
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => {
                        onDeleteMemory(selectedMemory.id);
                        setSelectedId(null);
                      }}
                    >
                      Delete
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
    </div>
  );
}
