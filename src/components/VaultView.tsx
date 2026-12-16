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
  { id: 'commitment', label: 'Commitments' },
  { id: 'reflection', label: 'Reflections' },
  { id: 'backlog', label: 'Deep Backlog' },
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
          <p className="page-eyebrow">Encrypted Local Archive · Semantic Index</p>
          <h1 className="page-title">Memory Vault</h1>
          <p className="page-subtitle">
            Search across conversations, ideas, decisions, and your filtered ambient backlog — all
            indexed and encrypted on your device.
          </p>
        </div>
      </div>

      {/* Search & Category Filter */}
      <div style={{ position: 'relative', marginBottom: 14 }}>
        <Search
          size={16}
          style={{
            position: 'absolute',
            left: 14,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--ink-muted)',
          }}
        />
        <input
          id="vault-semantic-search"
          className="input"
          style={{ paddingLeft: 40 }}
          placeholder="Semantic search — e.g. 'API pricing', 'minimalist interiors', 'promise to Chidi'..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="filter-row" role="tablist" aria-label="Filter memories by category">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={category === cat.id}
            className={`filter-pill ${category === cat.id ? 'active' : ''}`}
            onClick={() => setCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Split Master-Detail Vault */}
      <div className="today-grid">
        <section className="surface-card" style={{ padding: '10px 18px' }}>
          {filtered.length === 0 ? (
            <p style={{ padding: '18px 6px', color: 'var(--ink-secondary)', fontSize: 14 }}>
              No memories match this filter or search query.
            </p>
          ) : (
            <div className="timeline-list">
              {filtered.map(({ memory, score }) => {
                const isSelected = selectedMemory?.id === memory.id;
                return (
                  <button
                    key={memory.id}
                    type="button"
                    onClick={() => {
                      onClearFocus();
                      setSelectedId(memory.id);
                    }}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      border: 'none',
                      borderBottom: '1px solid var(--border-hairline)',
                      background: isSelected ? 'var(--bg-subtle)' : 'transparent',
                      borderRadius: isSelected ? 10 : 0,
                      padding: '14px 12px',
                      margin: '2px 0',
                      transition: 'background 150ms ease',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        marginBottom: 4,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 11.5,
                          color: 'var(--ink-muted)',
                        }}
                      >
                        {memory.dateKey} · {memory.timeLabel}
                        {query.trim() && ` · match ${Math.round(score * 100)}%`}
                      </span>
                      <span className={`category-tag cat-${memory.category}`}>
                        {memory.category}
                      </span>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 14.5, marginBottom: 4 }}>
                      {memory.title}
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        color: 'var(--ink-secondary)',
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

        {/* Inspector Drawer */}
        <aside className="surface-card">
          {!selectedMemory ? (
            <p style={{ color: 'var(--ink-secondary)', fontSize: 14 }}>
              Select a memory to inspect its full encrypted transcript, tags, and export actions.
            </p>
          ) : (
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <span className={`category-tag cat-${selectedMemory.category}`}>
                  {selectedMemory.category}
                </span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    color: 'var(--ink-muted)',
                  }}
                >
                  {selectedMemory.dateKey} · {selectedMemory.timeLabel}
                </span>
              </div>

              <h2 className="section-heading" style={{ fontSize: 22, marginBottom: 8 }}>
                {selectedMemory.title}
              </h2>

              <p style={{ fontSize: 14, color: 'var(--ink-secondary)', marginTop: 0 }}>
                {selectedMemory.summary}
              </p>

              <div className="moment-meta-row" style={{ marginBottom: 14 }}>
                {selectedMemory.speakers.map((s) => (
                  <span key={s} className="tag-chip">
                    {s}
                  </span>
                ))}
                {selectedMemory.tags.map((t) => (
                  <span key={t} className="tag-chip">
                    #{t}
                  </span>
                ))}
              </div>

              {selectedMemory.redactions.length > 0 && (
                <div
                  className="vault-status-pill"
                  style={{ marginBottom: 14, justifyContent: 'flex-start' }}
                >
                  <ShieldCheck size={15} />
                  {selectedMemory.redactions.length} sensitive item(s) automatically redacted before
                  storage.
                </div>
              )}

              <div className="transcript-drawer">
                <div className="transcript-drawer-label">Raw Local Transcript</div>
                {selectedMemory.rawTranscript}
              </div>

              {selectedMemory.deepBacklogNotes && (
                <div className="transcript-drawer">
                  <div className="transcript-drawer-label">Deep Backlog Context</div>
                  {selectedMemory.deepBacklogNotes}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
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
