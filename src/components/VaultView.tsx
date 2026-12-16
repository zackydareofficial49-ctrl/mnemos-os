'use client';

import React, { useMemo, useState } from 'react';
import { Copy, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { generateObsidianDailyNote } from '@/lib/connectors';
import { semanticSearchMemories } from '@/lib/intelligence';
import { CommitmentItem, MemoryCategory, MemoryEntry } from '@/types/memory';

interface VaultViewProps {
  memories: MemoryEntry[];
  commitments: CommitmentItem[];
  focusedMemoryId: string | null;
  onClearFocus: () => void;
  onDeleteMemory: (id: string) => void;
  onNotify: (msg: string) => void;
}

const CATEGORIES: Array<{ id: 'all' | MemoryCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'conversation', label: 'Conversations' },
  { id: 'idea', label: 'Ideas' },
  { id: 'decision', label: 'Decisions' },
  { id: 'ambition', label: 'Ambitions' },
  { id: 'commitment', label: 'Commitments' },
  { id: 'reflection', label: 'Reflections' },
  { id: 'backlog', label: 'Backlog' },
];

export function VaultView({
  memories,
  commitments,
  focusedMemoryId,
  onClearFocus,
  onDeleteMemory,
  onNotify,
}: VaultViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | MemoryCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(focusedMemoryId);

  const activeSelectedId = focusedMemoryId ?? selectedId ?? memories[0]?.id ?? null;

  const filtered = useMemo(() => {
    const byCategory =
      category === 'all' ? memories : memories.filter((m) => m.category === category);
    if (!query.trim()) {
      return byCategory.map((memory) => ({ memory, score: 1 }));
    }
    return semanticSearchMemories(query, byCategory, 30);
  }, [memories, category, query]);

  const selectedMemory = useMemo(
    () => memories.find((m) => m.id === activeSelectedId) ?? filtered[0]?.memory ?? null,
    [memories, activeSelectedId, filtered]
  );

  const handleCopyMarkdown = async (mem: MemoryEntry) => {
    const md = generateObsidianDailyNote(mem.dateKey, [mem], commitments, true);
    await navigator.clipboard.writeText(md);
    onNotify(`Copied "${mem.title}" as Obsidian Markdown.`);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="eyebrow">Encrypted Local Archive</p>
          <h1 className="large-title">Memory Vault</h1>
          <p className="page-lead">
            Instant semantic search across conversations, ideas, decisions, and your filtered
            backlog.
          </p>
        </div>
      </div>

      {/* Spotlight-style Search Field */}
      <div style={{ position: 'relative', marginBottom: 14 }}>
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
          placeholder="Search memories — e.g. 'API pricing', 'minimalist interiors', 'promise to Chidi'…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Apple Segmented Filter */}
      <div className="segmented-bar" role="tablist" aria-label="Filter memories by category">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={category === cat.id}
            className={`segmented-btn ${category === cat.id ? 'active' : ''}`}
            onClick={() => setCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="split-main">
        <section className="apple-card" style={{ padding: '12px 14px' }}>
          {filtered.length === 0 ? (
            <p style={{ padding: '18px 10px', color: 'var(--label-secondary)', fontSize: 14.5 }}>
              No memories match this filter or search query.
            </p>
          ) : (
            <div>
              {filtered.map(({ memory, score }) => {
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
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        marginBottom: 5,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          fontVariantNumeric: 'tabular-nums',
                          color: 'var(--label-tertiary)',
                        }}
                      >
                        {memory.dateKey} · {memory.timeLabel}
                        {query.trim() && ` · ${Math.round(score * 100)}% match`}
                      </span>
                      <span className={`cat-badge cat-${memory.category}`}>{memory.category}</span>
                    </div>
                    <div
                      style={{
                        fontWeight: 650,
                        fontSize: 15,
                        letterSpacing: '-0.015em',
                        marginBottom: 4,
                        color: 'var(--label-primary)',
                      }}
                    >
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
            </div>
          )}
        </section>

        {/* macOS-style Inspector Card */}
        <aside className="apple-card">
          {!selectedMemory ? (
            <p style={{ color: 'var(--label-secondary)', fontSize: 14.5 }}>
              Select a memory to inspect its full transcript and export options.
            </p>
          ) : (
            <div>
              <div className="moment-top" style={{ marginBottom: 12 }}>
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

              <div className="moment-footer" style={{ marginBottom: 14 }}>
                {selectedMemory.speakers.map((s) => (
                  <span key={s} className="meta-chip">
                    {s}
                  </span>
                ))}
                {selectedMemory.tags.map((t) => (
                  <span key={t} className="meta-chip">
                    #{t}
                  </span>
                ))}
              </div>

              {selectedMemory.redactions.length > 0 && (
                <div className="encryption-badge" style={{ marginBottom: 14 }}>
                  <ShieldCheck size={15} />
                  {selectedMemory.redactions.length} sensitive item(s) redacted locally.
                </div>
              )}

              <div className="transcript-box">
                <div className="transcript-heading">Encrypted Local Transcript</div>
                {selectedMemory.rawTranscript}
              </div>

              {selectedMemory.deepBacklogNotes && (
                <div className="transcript-box">
                  <div className="transcript-heading">Deep Backlog Context</div>
                  {selectedMemory.deepBacklogNotes}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-tinted"
                  onClick={() => handleCopyMarkdown(selectedMemory)}
                >
                  <Copy size={13} /> Copy Obsidian MD
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => {
                    onDeleteMemory(selectedMemory.id);
                    setSelectedId(null);
                  }}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
