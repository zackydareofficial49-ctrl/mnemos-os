'use client';

import React, { useMemo, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import {
  analyzeBehavioralInsights,
  answerMemoryQuestionLocally,
  semanticSearchMemories,
} from '@/lib/intelligence';
import { AskMessage, CommitmentItem, MemoryEntry, PrivacySettings } from '@/types/memory';

interface ReflectViewProps {
  memories: MemoryEntry[];
  commitments: CommitmentItem[];
  privacy: PrivacySettings;
  onJumpToMemory: (memoryId: string) => void;
}

const SUGGESTED_QUESTIONS = [
  'What did I promise someone three weeks ago?',
  'What business ideas have I discussed this month?',
  'What recurring problems have I been complaining about?',
  'What contradictions exist between my stated goals and my recorded actions?',
  'What did the client ask for in the minimalist interior meeting?',
];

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
  const [messages, setMessages] = useState<AskMessage[]>([
    {
      id: 'welcome-msg',
      role: 'assistant',
      content:
        'Ask anything across your encrypted personal memory — past promises, business ideas, recurring frustrations, or contradictions between your goals and daily actions. Everything runs locally unless you opt into a BYOK model.',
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
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      // Optional BYOK Gemini / OpenAI mode if user configured a key and disabled localOnlyMode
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

      // Default 100% On-Device Private Intelligence Engine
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

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="page-eyebrow">
            Metacognition & Recall ·{' '}
            {privacy.localOnlyMode || privacy.byokProvider === 'local'
              ? '100% On-Device Engine'
              : `BYOK (${privacy.byokProvider})`}
          </p>
          <h1 className="page-title">Reflect & Ask</h1>
          <p className="page-subtitle">
            Query weeks of lived conversations to surface forgotten promises, emerging ideas, and
            patterns you would otherwise miss.
          </p>
        </div>
      </div>

      <div className="reflect-layout">
        <section className="surface-card">
          <div className="prompt-chips">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                className="prompt-chip"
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
                          className="citation-btn"
                          onClick={() => onJumpToMemory(id)}
                        >
                          {mem.dateKey} · {mem.timeLabel} — {mem.title.slice(0, 34)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="chat-bubble assistant" style={{ color: 'var(--ink-muted)' }}>
                Searching encrypted local vault…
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
              placeholder="Ask your personal memory anything..."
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

        {/* Behavioral Awareness Panel */}
        <aside className="surface-card">
          <div className="section-row">
            <h2 className="section-heading" style={{ margin: 0 }}>
              Behavioral signals
            </h2>
            <Sparkles size={16} style={{ color: 'var(--accent-amber)' }} />
          </div>

          {insights.length === 0 ? (
            <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>
              Capture more conversations and decisions to surface behavioral patterns and
              contradictions automatically.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {insights.map((ins) => (
                <div
                  key={ins.id}
                  style={{
                    padding: 13,
                    borderRadius: 10,
                    background: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10.5,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color:
                        ins.kind === 'contradiction'
                          ? 'var(--accent-live)'
                          : ins.kind === 'unacted-decision'
                          ? 'var(--accent-amber)'
                          : 'var(--accent-safe)',
                      marginBottom: 4,
                    }}
                  >
                    {ins.kind.replace('-', ' ')}
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>{ins.title}</div>
                  <div style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>{ins.detail}</div>
                  {ins.relatedMemoryIds[0] && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ marginTop: 8, padding: '3px 0' }}
                      onClick={() => onJumpToMemory(ins.relatedMemoryIds[0])}
                    >
                      Inspect source memory →
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
