'use client';

import React, { useMemo, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import {
  analyzeBehavioralInsights,
  answerMemoryQuestionLocally,
  semanticSearchMemories,
} from '@/lib/intelligence';
import { answerAsEraPersona, EraPersona } from '@/lib/signatureFeatures';
import { AskMessage, CommitmentItem, MemoryEntry, PrivacySettings } from '@/types/memory';

interface ReflectViewProps {
  memories: MemoryEntry[];
  commitments: CommitmentItem[];
  privacy: PrivacySettings;
  onJumpToMemory: (memoryId: string) => void;
}

const ERA_OPTIONS: Array<{ id: EraPersona; label: string; hint: string }> = [
  { id: 'all', label: 'All Memory', hint: 'Search across your entire archive' },
  { id: '2024', label: '2024 Me', hint: 'Early foundations & speed-first mindset' },
  { id: '2025', label: '2025 Me', hint: 'Pivot to ownership & independent tools' },
  { id: '2026', label: '2026 Me', hint: 'Present focus, calm craft & Recall' },
  { id: 'debate', label: 'Debate: 2024 vs 2026', hint: 'Let two eras of yourself weigh in' },
];

const SUGGESTED_QUESTIONS: Record<EraPersona, string[]> = {
  all: [
    'Where did my personal intelligence idea originate?',
    'What did my younger self believe that I no longer believe?',
    'Which ambitions have remained consistent across my life?',
    'What did I promise someone three weeks ago?',
  ],
  '2024': [
    'What did you believe mattered most for momentum?',
    'What was your 10-year ambition back then?',
  ],
  '2025': [
    'Why did you stop trusting closed cloud apps?',
    'Where did the idea for personal memory begin?',
  ],
  '2026': [
    'How should I structure my week for deep craft?',
    'Which commitments should I close first?',
  ],
  debate: [
    'Should I say yes to more client meetings or protect deep work?',
    'Should we prioritize fast cloud growth or strict local privacy?',
  ],
};

function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function ReflectView({
  memories,
  commitments,
  privacy,
  onJumpToMemory,
}: ReflectViewProps) {
  const [era, setEra] = useState<EraPersona>('all');
  const [messages, setMessages] = useState<AskMessage[]>([
    {
      id: 'welcome-msg',
      role: 'assistant',
      content:
        'Ask anything across your life memory — or switch eras above to **talk to your past self** or watch **2024 You debate 2026 You** on a real decision.',
      timestamp: new Date().toISOString(),
      engine: 'local',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const insights = useMemo(
    () => analyzeBehavioralInsights(memories, commitments),
    [memories, commitments]
  );

  const memoryLookup = useMemo(() => {
    const map = new Map<string, MemoryEntry>();
    for (const m of memories) map.set(m.id, m);
    return map;
  }, [memories]);

  const askQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const userMsg: AskMessage = {
      id: `u-${crypto.randomUUID()}`,
      role: 'user',
      content: era === 'all' ? trimmed : `[${ERA_OPTIONS.find((e) => e.id === era)?.label}] ${trimmed}`,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      // Era-locked persona / Debate mode
      if (era !== 'all') {
        const eraResult = answerAsEraPersona(trimmed, era, memories);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${crypto.randomUUID()}`,
            role: 'assistant',
            content: eraResult.answer,
            citedMemoryIds: eraResult.citedMemoryIds,
            timestamp: new Date().toISOString(),
            engine: 'local',
          },
        ]);
        setLoading(false);
        return;
      }

      if (
        !privacy.localOnlyMode &&
        privacy.byokProvider !== 'local' &&
        privacy.byokApiKey.trim()
      ) {
        const topMatches = semanticSearchMemories(trimmed, memories, 5);
        const contextText = topMatches
          .map(
            ({ memory }) =>
              `[${memory.dateKey} ${memory.timeLabel}] ${memory.title} (${memory.category}): ${memory.summary}`
          )
          .join('\n');

        const res = await fetch('/api/intelligence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: privacy.byokProvider,
            apiKey: privacy.byokApiKey.trim(),
            question: trimmed,
            context: `${contextText}\n\nOpen Commitments:\n${commitments
              .filter((c) => !c.completed)
              .map((c) => `- ${c.text} (${c.dueLabel ?? 'open'})`)
              .join('\n')}`,
          }),
        });
        const data = await res.json();
        if (data?.ok && data.answer) {
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${crypto.randomUUID()}`,
              role: 'assistant',
              content: data.answer,
              citedMemoryIds: topMatches.map((m) => m.memory.id),
              timestamp: new Date().toISOString(),
              engine: privacy.byokProvider,
            },
          ]);
          setLoading(false);
          return;
        }
      }

      const localResult = answerMemoryQuestionLocally(trimmed, memories, commitments);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${crypto.randomUUID()}`,
          role: 'assistant',
          content: localResult.answer,
          citedMemoryIds: localResult.citedMemoryIds,
          timestamp: new Date().toISOString(),
          engine: 'local',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const activeEraMeta = ERA_OPTIONS.find((e) => e.id === era)!;

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="eyebrow">Converse With Your History</p>
          <h1 className="large-title">Ask Recall</h1>
          <p className="page-lead">
            Query your entire memory, or talk directly to a past version of yourself grounded in
            what you actually believed in that chapter.
          </p>
        </div>
      </div>

      {/* Talk to Your Past Self — Era Selector */}
      <div className="segmented-bar" role="tablist" aria-label="Choose memory era">
        {ERA_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            id={`era-tab-${opt.id}`}
            type="button"
            className={`segmented-btn ${era === opt.id ? 'active' : ''}`}
            onClick={() => setEra(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="split-main">
        <section className="apple-card">
          <div
            style={{
              fontSize: 12.5,
              fontWeight: 600,
              color: 'var(--sys-blue)',
              marginBottom: 12,
            }}
          >
            {activeEraMeta.label} · {activeEraMeta.hint}
          </div>

          <div className="prompt-grid">
            {SUGGESTED_QUESTIONS[era].map((q) => (
              <button
                key={q}
                type="button"
                className="prompt-pill"
                onClick={() => askQuestion(q)}
              >
                {q}
              </button>
            ))}
          </div>

          <div className="chat-stream" aria-live="polite">
            {messages.map((msg) => (
              <div key={msg.id} className={`chat-bubble ${msg.role}`}>
                <div>{renderFormattedText(msg.content)}</div>

                {msg.citedMemoryIds && msg.citedMemoryIds.length > 0 && (
                  <div className="citation-row">
                    {msg.citedMemoryIds.map((id) => {
                      const mem = memoryLookup.get(id);
                      if (!mem) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          className="citation-chip"
                          onClick={() => onJumpToMemory(id)}
                        >
                          {mem.dateKey} · {mem.title.slice(0, 32)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="chat-bubble assistant" style={{ color: 'var(--label-tertiary)' }}>
                Thinking through your memories…
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askQuestion(input);
            }}
            style={{ display: 'flex', gap: 10 }}
          >
            <input
              id="reflect-ask-input"
              className="input"
              style={{ borderRadius: 999, paddingLeft: 18 }}
              placeholder={
                era === 'debate'
                  ? 'Ask a life decision for 2024 You & 2026 You to debate…'
                  : era === 'all'
                  ? 'Ask anything from your memory…'
                  : `Ask ${activeEraMeta.label} a question…`
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              id="reflect-ask-submit"
              type="submit"
              className="btn btn-primary"
              disabled={loading || !input.trim()}
            >
              <Send size={15} /> Ask
            </button>
          </form>
        </section>

        <aside className="apple-card">
          <div className="section-header">
            <h2 className="title-2" style={{ margin: 0 }}>
              Signals
            </h2>
            <Sparkles size={16} style={{ color: 'var(--sys-orange)' }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {insights.map((ins) => (
              <div
                key={ins.id}
                style={{
                  padding: 15,
                  borderRadius: 16,
                  background: 'var(--bg-fill-tertiary)',
                  border: '1px solid var(--separator)',
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color:
                      ins.kind === 'contradiction'
                        ? 'var(--sys-red)'
                        : ins.kind === 'unacted-decision'
                        ? 'var(--sys-orange-text)'
                        : 'var(--sys-blue)',
                    marginBottom: 4,
                  }}
                >
                  {ins.kind.replace('-', ' ')}
                </div>
                <div style={{ fontWeight: 650, fontSize: 14.5, marginBottom: 4 }}>{ins.title}</div>
                <div style={{ fontSize: 13.5, color: 'var(--label-secondary)', lineHeight: 1.48 }}>
                  {ins.detail}
                </div>
                {ins.relatedMemoryIds[0] && (
                  <button
                    type="button"
                    style={{
                      marginTop: 8,
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      fontSize: 13,
                      fontWeight: 600,
                      color: 'var(--sys-blue)',
                    }}
                    onClick={() => onJumpToMemory(ins.relatedMemoryIds[0])}
                  >
                    Read memory →
                  </button>
                )}
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
