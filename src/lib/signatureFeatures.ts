import { CommitmentItem, DecisionCapsule, MemoryEntry } from '@/types/memory';
import { semanticSearchMemories } from './intelligence';

/**
 * 1. LIVE DÉJÀ VU RESONANCE ENGINE
 * Surfaces forgotten past memories or open promises in real time as the user speaks or writes.
 */
export interface DejaVuMatch {
  memory: MemoryEntry;
  score: number;
  reason: string;
  relatedCommitment?: CommitmentItem;
}

export function findDejaVuResonance(
  liveText: string,
  memories: MemoryEntry[],
  commitments: CommitmentItem[]
): DejaVuMatch | null {
  const trimmed = liveText.trim();
  if (trimmed.length < 18) return null;

  const historical = memories.filter((m) => m.category !== 'backlog');
  const hits = semanticSearchMemories(trimmed, historical, 3);
  const top = hits[0];
  if (!top || top.score < 0.14) return null;

  const linkedCommitment = commitments.find(
    (c) => !c.completed && c.sourceMemoryId === top.memory.id
  );

  const otherSpeaker = top.memory.speakers.find((s) => s.toLowerCase() !== 'you');
  let reason = `Echoes "${top.memory.title.split('—').pop()?.trim() || top.memory.title}" (${top.memory.dateKey})`;
  if (linkedCommitment) {
    reason = `Open promise linked: "${linkedCommitment.text}"`;
  } else if (otherSpeaker) {
    reason = `You discussed something similar with ${otherSpeaker} on ${top.memory.dateKey}`;
  }

  return {
    memory: top.memory,
    score: top.score,
    reason,
    relatedCommitment: linkedCommitment,
  };
}

/**
 * 2. PRE-MEETING PEOPLE BRIEF ENGINE
 * Compiles a 10-second relationship dossier for anyone in the user's circle.
 */
export interface PersonBrief {
  name: string;
  totalInteractions: number;
  lastTalkedDate: string;
  lastSummary: string;
  openPromises: CommitmentItem[];
  completedPromises: CommitmentItem[];
  preferencesAndContext: string[];
  energyTone: 'Energizing' | 'Balanced' | 'Intense';
  recentMemories: MemoryEntry[];
}

export function buildPersonBrief(
  personName: string,
  memories: MemoryEntry[],
  commitments: CommitmentItem[]
): PersonBrief {
  const lower = personName.trim().toLowerCase();
  const related = memories
    .filter(
      (m) =>
        m.category !== 'backlog' &&
        (m.speakers.some((s) => s.toLowerCase() === lower) ||
          m.rawTranscript.toLowerCase().includes(lower) ||
          m.title.toLowerCase().includes(lower))
    )
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  const openPromises = commitments.filter(
    (c) =>
      !c.completed &&
      (c.person?.toLowerCase() === lower || c.text.toLowerCase().includes(lower))
  );
  const completedPromises = commitments.filter(
    (c) =>
      c.completed &&
      (c.person?.toLowerCase() === lower || c.text.toLowerCase().includes(lower))
  );

  // Extract preference/style clues from summaries & transcripts
  const preferences: string[] = [];
  for (const m of related) {
    const sentences = `${m.summary} ${m.rawTranscript}`
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim());
    for (const s of sentences) {
      if (/\b(prefer|love|want|lean|like|avoid|priority|never|always|need)\b/i.test(s)) {
        const clean = s.replace(/^[A-Z][a-zA-Z]{1,18}\s*:\s*/, '').trim();
        if (clean.length >= 18 && clean.length <= 150 && !preferences.includes(clean)) {
          preferences.push(clean);
        }
      }
      if (preferences.length >= 3) break;
    }
    if (preferences.length >= 3) break;
  }

  const positiveCount = related.filter((m) => m.sentiment === 'positive').length;
  const tenseCount = related.filter((m) => m.sentiment === 'tense').length;
  const energyTone: PersonBrief['energyTone'] =
    tenseCount > positiveCount
      ? 'Intense'
      : positiveCount >= Math.max(1, Math.ceil(related.length / 2))
      ? 'Energizing'
      : 'Balanced';

  return {
    name: personName,
    totalInteractions: related.length,
    lastTalkedDate: related[0]?.dateKey ?? 'Not yet',
    lastSummary:
      related[0]?.summary ?? 'No recent recorded conversation yet.',
    openPromises,
    completedPromises,
    preferencesAndContext:
      preferences.length > 0
        ? preferences
        : related.slice(0, 2).map((m) => m.summary),
    energyTone,
    recentMemories: related.slice(0, 5),
  };
}

/**
 * 3. DECISION TIME CAPSULES SEEDER
 */
export function createInitialCapsules(anchorDateKey = '2026-12-18'): DecisionCapsule[] {
  const baseMs = Date.parse(`${anchorDateKey}T12:00:00Z`) || Date.parse('2026-12-18T12:00:00Z');
  const in90Days = new Date(baseMs + 90 * 86400_000).toISOString().slice(0, 10);
  return [
    {
      id: 'cap-deep-work',
      title: 'Zero-meeting Tuesday & Thursday mornings',
      decisionText:
        'Keep Tuesday and Thursday 08:00–12:00 completely free of calls to accelerate deep craftsmanship.',
      expectedOutcome:
        'Ship core product milestones 2× faster with lower evening fatigue.',
      sealedAt: '2026-11-18',
      unlockAt: anchorDateKey,
      horizonDays: 30,
      status: 'ready',
      sourceMemoryId: 'mem-12d-ago',
    },
    {
      id: 'cap-local-first',
      title: 'Local-first privacy before cloud convenience',
      decisionText:
        'Encrypt all personal memory locally and export portable Markdown/Obsidian notes instead of locking into closed clouds.',
      expectedOutcome:
        'Zero vendor lock-in and complete trust when storing years of personal conversations.',
      sealedAt: '2025-04-03',
      unlockAt: '2026-04-03',
      horizonDays: 365,
      status: 'reviewed',
      actualOutcome: 'worked',
      reflectionNote:
        'Best architectural call I made — became the foundation of Recall itself.',
      sourceMemoryId: 'mem-2025-ownership',
    },
    {
      id: 'cap-api-partnership',
      title: 'License Recall API & MCP to B2B partners',
      decisionText:
        'Send volume pricing tiers to Tunde and test whether external teams pay for our memory ingestion & search layer.',
      expectedOutcome:
        'Land our first paying B2B partner while keeping the consumer app privacy-first.',
      sealedAt: anchorDateKey,
      unlockAt: in90Days,
      horizonDays: 90,
      status: 'sealed',
      sourceMemoryId: 'mem-today-1240',
    },
  ];
}

/**
 * 4. ENERGY & BLIND-SPOT MIRROR ENGINE
 */
export interface EnergyItem {
  label: string;
  kind: 'person' | 'theme';
  score: number; // -100 to +100
  toneLabel: 'Energizing' | 'Steady' | 'Draining';
  count: number;
}

export interface BlindSpotReport {
  energyMap: EnergyItem[];
  valueDrifts: Array<{
    statedGoal: string;
    observedReality: string;
    alignmentPct: number;
    memoryIds: string[];
  }>;
  ghostIdeas: MemoryEntry[];
}

export function computeEnergyAndBlindSpots(
  memories: MemoryEntry[],
  commitments: CommitmentItem[]
): BlindSpotReport {
  const active = memories.filter((m) => m.category !== 'backlog');
  const sentimentScore = (s: MemoryEntry['sentiment']) =>
    s === 'positive' ? 1 : s === 'tense' ? -1 : 0.2;

  const bucket = new Map<string, { kind: 'person' | 'theme'; sum: number; count: number }>();

  for (const m of active) {
    const val = sentimentScore(m.sentiment);
    for (const sp of m.speakers) {
      if (!sp || sp.toLowerCase() === 'you' || sp.includes('Background')) continue;
      const key = `p:${sp}`;
      const prev = bucket.get(key) ?? { kind: 'person', sum: 0, count: 0 };
      prev.sum += val;
      prev.count += 1;
      bucket.set(key, prev);
    }
    for (const tag of m.tags) {
      if (['conversation', 'idea', 'decision', 'commitment', 'reflection', 'ambition'].includes(tag)) {
        continue;
      }
      const key = `t:#${tag}`;
      const prev = bucket.get(key) ?? { kind: 'theme', sum: 0, count: 0 };
      prev.sum += val;
      prev.count += 1;
      bucket.set(key, prev);
    }
  }

  const energyMap: EnergyItem[] = Array.from(bucket.entries())
    .filter(([, v]) => v.count >= 2)
    .map(([k, v]) => {
      const avg = Math.round((v.sum / v.count) * 100);
      return {
        label: k.slice(2),
        kind: v.kind,
        score: avg,
        toneLabel: (avg >= 45 ? 'Energizing' : avg <= 0 ? 'Draining' : 'Steady') as EnergyItem['toneLabel'],
        count: v.count,
      };
    })
    .sort((a, b) => Math.abs(b.score) - Math.abs(a.score))
    .slice(0, 7);

  // Value-vs-Action Drift
  const valueDrifts: BlindSpotReport['valueDrifts'] = [];
  const deepWork = active.find((m) => /deep work|zero-meeting/i.test(`${m.title} ${m.rawTranscript}`));
  const tenseRef = active.find((m) => m.category === 'reflection' && m.sentiment === 'tense');
  if (deepWork && tenseRef) {
    valueDrifts.push({
      statedGoal: 'Protect calm focus & stop checking messages after 8 PM',
      observedReality:
        'Recent reflections note evening Slack replies and scattered thoughts across 3 apps.',
      alignmentPct: 58,
      memoryIds: [deepWork.id, tenseRef.id],
    });
  }
  const openOld = commitments.filter(
    (c) => !c.completed && Date.now() - new Date(c.createdAt).getTime() > 7 * 86400_000
  );
  if (openOld.length > 0) {
    valueDrifts.push({
      statedGoal: 'Follow through reliably on promises made to friends & collaborators',
      observedReality: `${openOld.length} promise made over a week ago is still open ("${openOld[0].text.slice(0, 56)}…").`,
      alignmentPct: 72,
      memoryIds: openOld.map((c) => c.sourceMemoryId).filter(Boolean) as string[],
    });
  }

  // Ghost Ideas: ideas that have NO linked commitment yet
  const commitmentSourceIds = new Set(commitments.map((c) => c.sourceMemoryId).filter(Boolean));
  const ghostIdeas = active
    .filter((m) => m.category === 'idea' && !commitmentSourceIds.has(m.id))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  return { energyMap, valueDrifts, ghostIdeas };
}

/**
 * 5. TALK TO YOUR PAST SELF (ERA-LOCKED PERSONAS + DEBATE MODE)
 */
export type EraPersona = 'all' | '2024' | '2025' | '2026' | 'debate';

export function answerAsEraPersona(
  question: string,
  era: Exclude<EraPersona, 'all'>,
  memories: MemoryEntry[]
): { answer: string; citedMemoryIds: string[] } {
  const byYear = (yr: string) =>
    memories.filter((m) => m.category !== 'backlog' && m.dateKey.startsWith(yr));

  const formatEraVoice = (yr: string, eraMemories: MemoryEntry[]) => {
    const matches = semanticSearchMemories(question, eraMemories, 2);
    const picked = matches.length > 0 ? matches.map((x) => x.memory) : eraMemories.slice(0, 2);
    if (picked.length === 0) {
      return {
        text: `I don't have recorded memories from ${yr} yet.`,
        ids: [] as string[],
      };
    }

    if (yr === '2024') {
      return {
        text: `Back in **2024**, I was optimizing for speed and responsiveness — believing constant availability drove momentum, while quietly dreaming of calm, enduring tools. Grounded in my notes back then ("${picked[0].title.split('—').pop()?.trim()}"), I'd probably tell you to say yes fast, build relentlessly, and keep that 10-year craft ambition alive.`,
        ids: picked.map((m) => m.id),
      };
    }
    if (yr === '2025') {
      return {
        text: `In **2025**, everything pivoted toward **ownership and independence**. After realizing we forget 90% of our sharpest conversations and losing trust in closed clouds ("${picked[0].title.split('—').pop()?.trim()}"), my advice is simple: own your data, build portable open tools, and never trade long-term sovereignty for short-term convenience.`,
        ids: picked.map((m) => m.id),
      };
    }
    return {
      text: `As **2026 You**, I've learned that calm focus beats noise every time. Looking at where we are today ("${picked[0].title.split('—').pop()?.trim()}"), protect your deep-work mornings, turn lived experiences into connected knowledge, and follow through cleanly on the promises that matter most.`,
      ids: picked.map((m) => m.id),
    };
  };

  if (era === 'debate') {
    const v2024 = formatEraVoice('2024', byYear('2024'));
    const v2026 = formatEraVoice('2026', byYear('2026'));
    return {
      answer: `**2024 You:**\n${v2024.text}\n\n**2026 You:**\n${v2026.text}`,
      citedMemoryIds: Array.from(new Set([...v2024.ids, ...v2026.ids])),
    };
  }

  const single = formatEraVoice(era, byYear(era));
  return { answer: single.text, citedMemoryIds: single.ids };
}
