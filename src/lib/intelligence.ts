import {
  BehavioralInsight,
  CommitmentItem,
  MemoryCategory,
  MemoryEntry,
  MemorySource,
  PrivacySettings,
  RedactionEvent,
} from '@/types/memory';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'up', 'about', 'into', 'over', 'after', 'is', 'am', 'are', 'was',
  'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will',
  'would', 'should', 'could', 'i', 'you', 'we', 'they', 'he', 'she', 'it', 'my',
  'your', 'our', 'their', 'this', 'that', 'these', 'those', 'what', 'which', 'who',
  'whom', 'when', 'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more',
  'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so',
  'than', 'too', 'very', 'just', 'can', 'me', 'him', 'her', 'us', 'them',
]);

export function redactSensitiveText(
  text: string,
  settings: PrivacySettings
): { cleaned: string; redactions: RedactionEvent[] } {
  if (!settings.autoRedactPII) {
    return { cleaned: text, redactions: [] };
  }

  let cleaned = text;
  const redactions: RedactionEvent[] = [];

  // Emails
  cleaned = cleaned.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, (match) => {
    redactions.push({ type: 'email', originalLength: match.length, placeholder: '[REDACTED_EMAIL]' });
    return '[REDACTED_EMAIL]';
  });

  // Payment cards (13-19 digits with optional spaces/dashes)
  cleaned = cleaned.replace(/\b(?:\d[ -]*?){13,19}\b/g, (match) => {
    redactions.push({ type: 'card', originalLength: match.length, placeholder: '[REDACTED_CARD]' });
    return '[REDACTED_CARD]';
  });

  // Phone numbers
  cleaned = cleaned.replace(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g, (match) => {
    redactions.push({ type: 'phone', originalLength: match.length, placeholder: '[REDACTED_PHONE]' });
    return '[REDACTED_PHONE]';
  });

  // PIN / Passcode numbers following keywords
  cleaned = cleaned.replace(/\b(pin|passcode|password|otp|code)\s*(is|:|=)?\s*[A-Za-z0-9@#$_-]{4,16}\b/gi, (match, kw) => {
    redactions.push({ type: 'pin', originalLength: match.length, placeholder: `${kw} [REDACTED_SECRET]` });
    return `${kw} [REDACTED_SECRET]`;
  });

  // Custom user-defined redaction terms
  for (const term of settings.customRedactTerms) {
    const trimmed = term.trim();
    if (!trimmed) continue;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
    cleaned = cleaned.replace(regex, (match) => {
      redactions.push({ type: 'custom', originalLength: match.length, placeholder: '[REDACTED_PRIVATE]' });
      return '[REDACTED_PRIVATE]';
    });
  }

  return { cleaned, redactions };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

function extractSpeakers(text: string): string[] {
  const matches = text.matchAll(/^([A-Z][a-zA-Z]{1,18})\s*:/gm);
  const speakers = new Set<string>();
  for (const m of matches) {
    speakers.add(m[1]);
  }
  if (speakers.size === 0) speakers.add('You');
  return Array.from(speakers);
}

function classifyMemory(text: string, filterNoise: boolean): {
  category: MemoryCategory;
  importance: 1 | 2 | 3;
  sentiment: MemoryEntry['sentiment'];
} {
  const lower = text.toLowerCase();

  if (
    filterNoise &&
    (lower.includes('[media') ||
      lower.includes('podcast') ||
      lower.includes('tv background') ||
      lower.includes('weather is') ||
      text.trim().split(/\s+/).length < 6)
  ) {
    return { category: 'backlog', importance: 1, sentiment: 'neutral' };
  }

  if (/\b(idea|brainstorm|concept|startup|what if we built|product|feature|invent)\b/i.test(lower)) {
    return { category: 'idea', importance: 3, sentiment: 'positive' };
  }

  if (/\b(decided|decision|going forward|from now on|we will use|agreed to|policy)\b/i.test(lower)) {
    return { category: 'decision', importance: 3, sentiment: 'reflective' };
  }

  if (/\b(i will|i'll|promise|send over|follow up|remind me|deadline|by friday|by monday|todo|commit)\b/i.test(lower)) {
    return { category: 'commitment', importance: 3, sentiment: 'positive' };
  }

  if (/\b(frustrated|tired of|complaining|reflect|noticed|habit|burnout|stress|grateful)\b/i.test(lower)) {
    return {
      category: 'reflection',
      importance: 2,
      sentiment: /\b(frustrated|tired|stress|burnout|annoyed)\b/i.test(lower) ? 'tense' : 'reflective',
    };
  }

  return { category: 'conversation', importance: 3, sentiment: 'neutral' };
}

function extractCommitments(text: string, memoryId: string, speakers: string[]): CommitmentItem[] {
  const sentences = text
    .replace(/\n+/g, '. ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: CommitmentItem[] = [];
  const patterns = [
    /\b(?:i will|i'll|i promise to|need to|have to|must|remind me to|let me|going to)\s+([^.!?]{8,190})/i,
    /\b(?:follow up with|send|prepare|review|schedule|call|email|research|build)\s+([^.!?]{6,170})/i,
  ];

  const otherPerson = speakers.find((s) => s.toLowerCase() !== 'you');

  for (const sentence of sentences) {
    for (const pattern of patterns) {
      const match = sentence.match(pattern);
      if (match) {
        let task = match[0]
          .replace(/^(you|me)\s*:\s*/i, '')
          .replace(/^(i will|i'll|i promise to|let me|remind me to|need to|have to|must|going to)\s+/i, '')
          .replace(/\s+(?:at|to|for|with|and)$/i, '')
          .trim();
        task = task.charAt(0).toUpperCase() + task.slice(1);
        if (task.length < 10) continue;

        const dueMatch = sentence.match(
          /\b(today|tomorrow|friday|monday|tuesday|wednesday|thursday|next week|this week|end of day|by \w+)\b/i
        );
        if (!items.some((i) => i.text.toLowerCase() === task.toLowerCase())) {
          items.push({
            id: `com-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            text: task,
            completed: false,
            dueLabel: dueMatch ? dueMatch[0].charAt(0).toUpperCase() + dueMatch[0].slice(1) : 'Captured today',
            sourceMemoryId: memoryId,
            createdAt: new Date().toISOString(),
            person: otherPerson,
            syncedTo: [],
          });
        }
        break;
      }
    }
    if (items.length >= 3) break;
  }

  return items;
}

function extractTags(text: string, category: MemoryCategory): string[] {
  const tokens = tokenize(text);
  const freq = new Map<string, number>();
  for (const t of tokens) {
    if (t.length < 4) continue;
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }
  const top = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([word]) => word);

  const set = new Set<string>([category, ...top]);
  return Array.from(set).slice(0, 5);
}

function trimAtWordBoundary(str: string, maxLen: number): string {
  if (str.length <= maxLen) return str;
  const cut = str.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '')}…`;
}

function buildTitleAndSummary(text: string, category: MemoryCategory): { title: string; summary: string } {
  const cleanedSentences = text
    .replace(/^[A-Z][a-zA-Z]{1,18}\s*:\s*/gm, '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 8);

  const first = cleanedSentences[0] ?? text.trim().slice(0, 90);
  const second = cleanedSentences[1] ?? '';

  const prefixMap: Record<MemoryCategory, string> = {
    conversation: 'Conversation',
    idea: 'New idea',
    decision: 'Decision',
    commitment: 'Commitment',
    reflection: 'Reflection',
    backlog: 'Filtered ambient audio',
  };

  const snippet = trimAtWordBoundary(first.replace(/[.!?]+$/, ''), 58);
  const title = `${prefixMap[category]} — ${snippet}`;
  const rawSummary = second ? `${first} ${second}` : first;
  const summary = trimAtWordBoundary(rawSummary, 310);
  return { title, summary };
}

export function processTranscriptLocally(
  rawInput: string,
  settings: PrivacySettings,
  options?: {
    source?: MemorySource;
    customTitle?: string;
    durationSec?: number;
    tags?: string[];
  }
): { memory: MemoryEntry; extractedCommitments: CommitmentItem[] } {
  const { cleaned, redactions } = redactSensitiveText(rawInput.trim(), settings);
  const speakers = extractSpeakers(cleaned);
  const { category, importance, sentiment } = classifyMemory(cleaned, settings.filterBackgroundNoise);
  const now = new Date();
  const dateKey = now.toISOString().slice(0, 10);
  const timeLabel = now.toTimeString().slice(0, 5);
  const id = `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const { title, summary } = buildTitleAndSummary(cleaned, category);
  const extractedCommitments =
    category === 'backlog' ? [] : extractCommitments(cleaned, id, speakers);

  const tags = Array.from(new Set([...(options?.tags ?? []), ...extractTags(cleaned, category)])).slice(0, 6);

  const memory: MemoryEntry = {
    id,
    timestamp: now.toISOString(),
    dateKey,
    timeLabel,
    title: options?.customTitle?.trim() || title,
    summary,
    rawTranscript: cleaned,
    deepBacklogNotes:
      cleaned.length > 260
        ? `Full ${cleaned.split(/\s+/).length}-word local transcript archived in encrypted deep backlog.`
        : undefined,
    category,
    source: options?.source ?? 'ambient-mic',
    speakers,
    tags,
    sentiment,
    importance,
    durationSec: options?.durationSec ?? Math.max(15, Math.round(cleaned.split(/\s+/).length * 0.45)),
    redactions,
    syncedTo: [],
  };

  return { memory, extractedCommitments };
}

/**
 * Local TF-IDF + Cosine Similarity Semantic Search
 */
export function semanticSearchMemories(
  query: string,
  memories: MemoryEntry[],
  limit = 6
): Array<{ memory: MemoryEntry; score: number }> {
  const qTokens = tokenize(query);
  if (qTokens.length === 0) {
    return memories.slice(0, limit).map((memory) => ({ memory, score: 1 }));
  }

  const docs = memories.map((m) => {
    const corpus = `${m.title} ${m.summary} ${m.rawTranscript} ${m.tags.join(' ')} ${m.speakers.join(' ')} ${m.category} ${m.dateKey}`;
    return tokenize(corpus);
  });

  const df = new Map<string, number>();
  for (const tokens of docs) {
    const unique = new Set(tokens);
    for (const t of unique) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }
  }

  const N = Math.max(1, memories.length);
  const idf = (term: string) => Math.log((N + 1) / ((df.get(term) ?? 0) + 1)) + 1;

  // Query synonyms expansion for common personal memory questions
  const expandedQuery = [...qTokens];
  const lowerQ = query.toLowerCase();
  if (lowerQ.includes('promise') || lowerQ.includes('commit') || lowerQ.includes('owe')) {
    expandedQuery.push('promise', 'promised', 'commit', 'review', 'send', 'follow');
  }
  if (lowerQ.includes('idea') || lowerQ.includes('business') || lowerQ.includes('startup')) {
    expandedQuery.push('idea', 'business', 'product', 'startup', 'opportunity', 'partnership');
  }
  if (lowerQ.includes('complain') || lowerQ.includes('problem') || lowerQ.includes('frustrat')) {
    expandedQuery.push('frustrated', 'tired', 'losing', 'switching', 'fatigue', 'reflection');
  }
  if (lowerQ.includes('contradict') || lowerQ.includes('goal') || lowerQ.includes('habit')) {
    expandedQuery.push('decision', 'promised', 'block', 'deep-work', 'slack', 'habits');
  }

  const scored = memories.map((memory, idx) => {
    const docTokens = docs[idx];
    const tfDoc = new Map<string, number>();
    for (const t of docTokens) tfDoc.set(t, (tfDoc.get(t) ?? 0) + 1);

    let dot = 0;
    let qNorm = 0;
    let dNorm = 0;

    const qFreq = new Map<string, number>();
    for (const t of expandedQuery) qFreq.set(t, (qFreq.get(t) ?? 0) + 1);

    for (const [term, count] of qFreq.entries()) {
      const wq = count * idf(term);
      qNorm += wq * wq;
      const docCount = tfDoc.get(term) ?? 0;
      if (docCount > 0) {
        dot += wq * (docCount * idf(term));
      }
      // Partial stem bonus
      for (const [dTerm, dCount] of tfDoc.entries()) {
        if (dTerm !== term && (dTerm.startsWith(term.slice(0, 5)) || term.startsWith(dTerm.slice(0, 5)))) {
          dot += wq * (dCount * idf(dTerm)) * 0.45;
        }
      }
    }

    for (const [term, count] of tfDoc.entries()) {
      const wd = count * idf(term);
      dNorm += wd * wd;
    }

    const cosine = qNorm > 0 && dNorm > 0 ? dot / (Math.sqrt(qNorm) * Math.sqrt(dNorm)) : 0;
    return { memory, score: cosine };
  });

  return scored
    .filter((item) => item.score > 0.03)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Behavioral & Metacognition Pattern Analyzer
 */
export function analyzeBehavioralInsights(
  memories: MemoryEntry[],
  commitments: CommitmentItem[]
): BehavioralInsight[] {
  const insights: BehavioralInsight[] = [];

  // 1. Overdue / lingering promises
  const openOld = commitments.filter((c) => {
    if (c.completed) return false;
    const ageDays = (Date.now() - new Date(c.createdAt).getTime()) / (1000 * 60 * 60 * 24);
    return ageDays >= 7;
  });
  if (openOld.length > 0) {
    insights.push({
      id: 'ins-overdue-promises',
      kind: 'unacted-decision',
      title: `${openOld.length} older commitment${openOld.length > 1 ? 's' : ''} still open`,
      detail: `You still have unfulfilled promises from over a week ago — including "${openOld[0].text}".`,
      relatedMemoryIds: openOld.map((c) => c.sourceMemoryId).filter(Boolean) as string[],
    });
  }

  // 2. Stated goal vs action contradiction
  const deepWorkDecision = memories.find((m) =>
    /deep work|zero-meeting|stop checking|after 8pm/i.test(`${m.title} ${m.rawTranscript}`)
  );
  const reflectionTension = memories.find(
    (m) => m.category === 'reflection' && m.sentiment === 'tense'
  );
  if (deepWorkDecision && reflectionTension) {
    insights.push({
      id: 'ins-goal-contradiction',
      kind: 'contradiction',
      title: 'Stated focus boundaries vs. evening habits',
      detail:
        'You committed to strict deep-work boundaries and offline evenings, yet recent reflections show late-night message replies and fragmented notes.',
      relatedMemoryIds: Array.from(new Set([deepWorkDecision.id, reflectionTension.id])),
    });
  }

  // 3. Recurring theme
  const tagCounts = new Map<string, string[]>();
  for (const m of memories) {
    if (m.category === 'backlog') continue;
    for (const tag of m.tags) {
      if (['conversation', 'idea', 'decision', 'commitment', 'reflection'].includes(tag)) continue;
      const list = tagCounts.get(tag) ?? [];
      list.push(m.id);
      tagCounts.set(tag, list);
    }
  }
  const topTheme = Array.from(tagCounts.entries()).sort((a, b) => b[1].length - a[1].length)[0];
  if (topTheme && topTheme[1].length >= 2) {
    insights.push({
      id: 'ins-recurring-theme',
      kind: 'recurring-theme',
      title: `Recurring focus area: #${topTheme[0]}`,
      detail: `"${topTheme[0]}" surfaced across ${topTheme[1].length} separate memories. Consider consolidating these into an Obsidian MOC or dedicated project brief.`,
      relatedMemoryIds: topTheme[1],
    });
  }

  // 4. Idea momentum
  const ideas = memories.filter((m) => m.category === 'idea');
  if (ideas.length >= 2) {
    insights.push({
      id: 'ins-idea-cluster',
      kind: 'pattern',
      title: `${ideas.length} voice-captured product & business ideas`,
      detail: `Your recent ideas cluster around local-first voice intelligence and ambient workflows (${ideas.map((i) => i.title.split('—')[1]?.trim() || i.title).slice(0, 2).join('; ')}).`,
      relatedMemoryIds: ideas.map((i) => i.id),
    });
  }

  return insights;
}

/**
 * Local Grounded Q&A Synthesizer (runs 100% on-device with citations)
 */
export function answerMemoryQuestionLocally(
  question: string,
  memories: MemoryEntry[],
  commitments: CommitmentItem[]
): { answer: string; citedMemoryIds: string[] } {
  const lower = question.toLowerCase();

  // Specialized path: promises / commitments
  if (/\b(promise|promised|commit|commitment|owe|three weeks|3 weeks|pending|todo)\b/.test(lower)) {
    const open = commitments.filter((c) => !c.completed);
    const oldPromises = open.filter((c) => {
      const days = (Date.now() - new Date(c.createdAt).getTime()) / (1000 * 60 * 60 * 24);
      return days >= 7;
    });
    const cited = open.map((c) => c.sourceMemoryId).filter(Boolean) as string[];
    const lines: string[] = [];

    if (lower.includes('three weeks') || lower.includes('3 weeks')) {
      if (oldPromises.length > 0) {
        lines.push(`Looking back ~3 weeks in your encrypted vault, I found ${oldPromises.length} unfulfilled promise${oldPromises.length > 1 ? 's' : ''}:`);
        for (const c of oldPromises) {
          lines.push(`• **${c.text}** (${c.dueLabel ?? c.createdAt.slice(0, 10)})`);
        }
      } else {
        lines.push('No overdue promises from three weeks ago were found in your vault.');
      }
    } else {
      lines.push(`You currently have **${open.length} open commitments** tracked across your conversations:`);
      for (const c of open.slice(0, 5)) {
        lines.push(`• **${c.text}** — *${c.dueLabel ?? 'Open'}*${c.person ? ` (with ${c.person})` : ''}`);
      }
    }

    return { answer: lines.join('\n'), citedMemoryIds: Array.from(new Set(cited)) };
  }

  // Specialized path: contradictions / goals vs actions
  if (/\b(contradict|stated goals|recorded actions|blind spot|pattern|complain)\b/.test(lower)) {
    const insights = analyzeBehavioralInsights(memories, commitments);
    const matches = semanticSearchMemories(question, memories, 4);
    const cited = Array.from(
      new Set([
        ...insights.flatMap((i) => i.relatedMemoryIds),
        ...matches.map((m) => m.memory.id),
      ])
    ).slice(0, 5);

    const lines = ['Here is what your recorded memory reveals when comparing stated intentions against daily reflections:'];
    for (const ins of insights) {
      lines.push(`• **${ins.title}:** ${ins.detail}`);
    }
    return { answer: lines.join('\n'), citedMemoryIds: cited };
  }

  // General semantic recall
  const matches = semanticSearchMemories(question, memories, 4);
  if (matches.length === 0) {
    return {
      answer:
        'I searched your encrypted local memory vault and did not find a direct match for that question yet. Try capturing a conversation or importing your Google Keep / Obsidian notes first.',
      citedMemoryIds: [],
    };
  }

  const lines = [
    `I found **${matches.length} relevant ${matches.length === 1 ? 'memory' : 'memories'}** in your local vault:`,
  ];
  for (const { memory } of matches) {
    lines.push(`• **${memory.dateKey} · ${memory.timeLabel} — ${memory.title}**: ${memory.summary}`);
  }

  const linkedCommitments = commitments.filter(
    (c) => !c.completed && c.sourceMemoryId && matches.some((m) => m.memory.id === c.sourceMemoryId)
  );
  if (linkedCommitments.length > 0) {
    lines.push('');
    lines.push(`**Related open commitments:**`);
    for (const c of linkedCommitments) {
      lines.push(`• [ ] ${c.text}${c.dueLabel ? ` (${c.dueLabel})` : ''}`);
    }
  }

  return {
    answer: lines.join('\n'),
    citedMemoryIds: matches.map((m) => m.memory.id),
  };
}

export const SIMULATED_CONVERSATIONS = [
  {
    label: 'Product Strategy Call with Maya',
    transcript:
      'Maya: Before we ship the beta next Tuesday, we really need an Obsidian vault sync and a clean Google Keep importer so people can bring their existing notes.\nYou: Agreed. I will build both the direct Obsidian Markdown sync and a Google Keep Takeout JSON importer today, and email Maya at maya.lin@studioflow.io with the live Vercel preview link.\nMaya: Also remember our test passcode is 482910 — please make sure sensitive numbers get redacted locally.',
  },
  {
    label: 'Startup Idea — Voice-First Morning Brief',
    transcript:
      'You: Quick idea while walking — what if Recall generates a 60-second audio morning briefing at 7:30am summarizing yesterday’s unresolved commitments and who I am meeting today? That would pair naturally with AirPods or earbuds without ever needing a separate pendant.',
  },
  {
    label: 'Background Cafe / Podcast Noise (Auto-Filter Test)',
    transcript:
      '[Media audio detected] Welcome back to the distributed systems podcast where we break down local-first sync engines and SQLite replication at the edge...',
  },
];
