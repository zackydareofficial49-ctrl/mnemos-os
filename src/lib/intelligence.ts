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

  cleaned = cleaned.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, (match) => {
    redactions.push({ type: 'email', originalLength: match.length, placeholder: '[REDACTED_EMAIL]' });
    return '[REDACTED_EMAIL]';
  });

  cleaned = cleaned.replace(/\b(?:\d[ -]*?){13,19}\b/g, (match) => {
    redactions.push({ type: 'card', originalLength: match.length, placeholder: '[REDACTED_CARD]' });
    return '[REDACTED_CARD]';
  });

  cleaned = cleaned.replace(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g, (match) => {
    redactions.push({ type: 'phone', originalLength: match.length, placeholder: '[REDACTED_PHONE]' });
    return '[REDACTED_PHONE]';
  });

  cleaned = cleaned.replace(/\b(pin|passcode|password|otp|code)\s*(is|:|=)?\s*[A-Za-z0-9@#$_-]{4,16}\b/gi, (match, kw) => {
    redactions.push({ type: 'pin', originalLength: match.length, placeholder: `${kw} [REDACTED_SECRET]` });
    return `${kw} [REDACTED_SECRET]`;
  });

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

function classifyMemory(
  text: string,
  filterNoise: boolean,
  source?: MemorySource
): {
  category: MemoryCategory;
  importance: 1 | 2 | 3;
  sentiment: MemoryEntry['sentiment'];
} {
  const lower = text.toLowerCase();

  if (
    filterNoise &&
    source !== 'unspoken-thought' &&
    (lower.includes('[media') ||
      lower.includes('podcast') ||
      lower.includes('tv background') ||
      text.trim().split(/\s+/).length < 6)
  ) {
    return { category: 'backlog', importance: 1, sentiment: 'neutral' };
  }

  if (/\b(ambition|north star|ten years|life goal|purpose|philosophy|sovereignty|calling)\b/i.test(lower)) {
    return { category: 'ambition', importance: 3, sentiment: 'reflective' };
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

  if (
    source === 'unspoken-thought' ||
    /\b(frustrated|tired of|complaining|reflect|noticed|habit|burnout|stress|grateful|believe|feel)\b/i.test(lower)
  ) {
    return {
      category: 'reflection',
      importance: 3,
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
    ambition: 'Ambition',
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
  const { category, importance, sentiment } = classifyMemory(
    cleaned,
    settings.filterBackgroundNoise,
    options?.source
  );
  const now = new Date();
  const dateKey = now.toISOString().slice(0, 10);
  const timeLabel = now.toTimeString().slice(0, 5);
  const id = `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const { title, summary } = buildTitleAndSummary(cleaned, category);
  const extractedCommitments =
    category === 'backlog' ? [] : extractCommitments(cleaned, id, speakers);

  const tags = Array.from(
    new Set([...(options?.tags ?? []), ...extractTags(cleaned, category)])
  ).slice(0, 6);

  const memory: MemoryEntry = {
    id,
    timestamp: now.toISOString(),
    dateKey,
    timeLabel,
    chapter: `${now.getFullYear()} · Personal Intelligence`,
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
    const corpus = `${m.title} ${m.summary} ${m.rawTranscript} ${m.tags.join(' ')} ${m.speakers.join(' ')} ${m.category} ${m.dateKey} ${m.chapter ?? ''}`;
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

  const expandedQuery = [...qTokens];
  const lowerQ = query.toLowerCase();
  if (lowerQ.includes('promise') || lowerQ.includes('commit') || lowerQ.includes('owe')) {
    expandedQuery.push('promise', 'promised', 'commit', 'review', 'send', 'follow');
  }
  if (lowerQ.includes('idea') || lowerQ.includes('origin') || lowerQ.includes('business')) {
    expandedQuery.push('idea', 'origin', 'spark', 'business', 'ambient-ai', 'knowledge-graph');
  }
  if (lowerQ.includes('believe') || lowerQ.includes('philosophy') || lowerQ.includes('younger')) {
    expandedQuery.push('belief', 'philosophy', 'shift', 'earlier', 'sovereignty', 'hustle');
  }
  if (lowerQ.includes('ambition') || lowerQ.includes('consistent') || lowerQ.includes('goal')) {
    expandedQuery.push('ambition', 'ownership', 'craft', 'north', 'star');
  }
  if (lowerQ.includes('relationship') || lowerQ.includes('people') || lowerQ.includes('evolve')) {
    expandedQuery.push('amara', 'tunde', 'chidi', 'david', 'relationships', 'design', 'partnership');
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
      if (docCount > 0) dot += wq * (docCount * idf(term));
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

export function analyzeBehavioralInsights(
  memories: MemoryEntry[],
  commitments: CommitmentItem[]
): BehavioralInsight[] {
  const insights: BehavioralInsight[] = [];

  // 1. Multi-year philosophy evolution
  const earlierBelief = memories.find((m) => m.id === 'mem-2024-hustle');
  const deepWorkDecision = memories.find((m) => m.id === 'mem-12d-ago');
  if (earlierBelief && deepWorkDecision) {
    insights.push({
      id: 'ins-philosophy-evolution',
      kind: 'evolution',
      title: 'Philosophy shift: Constant availability → Protected deep work',
      detail:
        'In 2024 you believed hyper-responsiveness drove momentum; by late 2026 you shifted to protecting zero-meeting deep work blocks and calm craft.',
      relatedMemoryIds: [earlierBelief.id, deepWorkDecision.id],
    });
  }

  // 2. Overdue promises
  const openOld = commitments.filter((c) => {
    if (c.completed) return false;
    const ageDays = (Date.now() - new Date(c.createdAt).getTime()) / (1000 * 60 * 60 * 24);
    return ageDays >= 7;
  });
  if (openOld.length > 0) {
    insights.push({
      id: 'ins-overdue-promises',
      kind: 'unacted-decision',
      title: `${openOld.length} older promise${openOld.length > 1 ? 's' : ''} still open`,
      detail: `Including "${openOld[0].text}" from ${openOld[0].createdAt.slice(0, 10)}.`,
      relatedMemoryIds: openOld.map((c) => c.sourceMemoryId).filter(Boolean) as string[],
    });
  }

  // 3. Goal vs action contradiction
  const reflectionTension = memories.find(
    (m) => m.category === 'reflection' && m.sentiment === 'tense' && m.dateKey.startsWith('2026')
  );
  if (deepWorkDecision && reflectionTension) {
    insights.push({
      id: 'ins-goal-contradiction',
      kind: 'contradiction',
      title: 'Stated focus boundaries vs. evening habits',
      detail:
        'You committed to strict deep-work boundaries and offline evenings, yet recent unspoken reflections note late-night replies and scattered notes.',
      relatedMemoryIds: Array.from(new Set([deepWorkDecision.id, reflectionTension.id])),
    });
  }

  // 4. Consistent lifelong ambition
  const ambitions = memories.filter((m) => m.category === 'ambition' || m.tags.includes('ambition'));
  if (ambitions.length >= 2) {
    insights.push({
      id: 'ins-consistent-ambition',
      kind: 'pattern',
      title: `Consistent north star across ${ambitions.length} chapters`,
      detail:
        'Digital ownership, calm design craft, and amplifying human memory have remained unbroken threads from 2024 through today.',
      relatedMemoryIds: ambitions.map((a) => a.id).slice(0, 3),
    });
  }

  return insights;
}

export function answerMemoryQuestionLocally(
  question: string,
  memories: MemoryEntry[],
  commitments: CommitmentItem[]
): { answer: string; citedMemoryIds: string[] } {
  const lower = question.toLowerCase();

  // 1. Idea origin / lineage traversal
  if (/\b(origin|originate|where did|start|spark|lineage|trace)\b/.test(lower)) {
    const sorted = [...memories]
      .filter((m) => m.tags.includes('ambient-ai') || m.tags.includes('knowledge-graph') || m.category === 'idea')
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

    if (sorted.length > 0) {
      const lines = [
        'Tracing the **lineage in your knowledge graph**, your Personal Intelligence / Recall vision evolved across four connected moments:',
      ];
      for (const m of sorted.slice(0, 4)) {
        lines.push(`• **${m.dateKey}** (${m.chapter ?? 'Archive'}) — **${m.title}**: ${m.summary}`);
      }
      return { answer: lines.join('\n'), citedMemoryIds: sorted.slice(0, 4).map((m) => m.id) };
    }
  }

  // 2. Philosophy / beliefs evolution ("What did my younger self believe...")
  if (/\b(younger self|philosophy|believe|changed|evolved|used to think)\b/.test(lower)) {
    const chronological = [...memories]
      .filter((m) => m.category === 'reflection' || m.category === 'decision' || m.category === 'ambition')
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

    const earliest = chronological.slice(0, 2);
    const latest = chronological.slice(-2);
    const cited = Array.from(new Set([...earliest, ...latest].map((m) => m.id)));

    const lines = [
      'Comparing your **earliest chapters** against your **recent decisions & reflections**:',
      '• **On work & attention:** In **2024**, you believed constant availability and evening Slack replies were the price of momentum. Today, you actively defend zero-meeting deep work blocks and calm focus.',
      '• **On technology & data:** Earlier convenience-first cloud habits gave way in **2025–2026** to strict local-first ownership, AES-256 encryption, and portable Markdown/Obsidian archives.',
    ];
    return { answer: lines.join('\n'), citedMemoryIds: cited };
  }

  // 3. Consistent ambitions
  if (/\b(ambition|consistent|north star|lifelong|decade|values)\b/.test(lower)) {
    const ambitions = memories
      .filter((m) => m.category === 'ambition' || m.tags.includes('ambition') || m.tags.includes('craft'))
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

    const lines = [
      `Across **${ambitions.length} recorded milestones**, three ambitions have stayed remarkably consistent:`,
      '• **Enduring, calm craft** — building tools and spaces that respect human attention rather than chasing short-term hype.',
      '• **Individual data ownership** — ensuring personal memory remains encrypted, portable, and never locked inside one vendor.',
      '• **Amplifying human memory** — turning lived conversations into an interconnected knowledge network.',
    ];
    return { answer: lines.join('\n'), citedMemoryIds: ambitions.slice(0, 4).map((m) => m.id) };
  }

  // 4. Promises / commitments
  if (/\b(promise|promised|commit|commitment|owe|three weeks|3 weeks|pending)\b/.test(lower)) {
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

  // 5. General semantic recall
  const matches = semanticSearchMemories(question, memories, 4);
  if (matches.length === 0) {
    return {
      answer:
        'I searched your encrypted personal archive and did not find a direct match yet. Capture a conversation, unspoken reflection, or import your Obsidian/Google Keep notes to grow your graph.',
      citedMemoryIds: [],
    };
  }

  const lines = [
    `I found **${matches.length} connected ${matches.length === 1 ? 'memory' : 'memories'}** in your life archive:`,
  ];
  for (const { memory } of matches) {
    lines.push(`• **${memory.dateKey} · ${memory.title}**: ${memory.summary}`);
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
