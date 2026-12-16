import {
  CommitmentItem,
  GraphEdge,
  GraphNode,
  GraphNodeType,
  KnowledgeGraphData,
  MemoryEntry,
} from '@/types/memory';

const IGNORED_TAGS = new Set([
  'conversation',
  'idea',
  'decision',
  'commitment',
  'reflection',
  'ambition',
  'backlog',
  'filtered',
]);

function categoryToNodeType(cat: MemoryEntry['category']): GraphNodeType {
  if (cat === 'idea') return 'idea';
  if (cat === 'decision') return 'decision';
  if (cat === 'ambition') return 'ambition';
  return 'memory';
}

/**
 * Builds an interconnected Obsidian-inspired personal knowledge graph
 * from memories, people, recurring themes, and explicit evolutionary links.
 */
export function buildKnowledgeGraph(
  memories: MemoryEntry[],
  maxDateKey?: string
): KnowledgeGraphData {
  const activeMemories = memories
    .filter((m) => m.category !== 'backlog')
    .filter((m) => (!maxDateKey ? true : m.dateKey <= maxDateKey))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const nodeMap = new Map<string, GraphNode>();
  const edgeMap = new Map<string, GraphEdge>();

  const addEdge = (
    source: string,
    target: string,
    relation: GraphEdge['relation'],
    dateKey: string
  ) => {
    if (source === target) return;
    const key = [source, target].sort().join('__') + `__${relation}`;
    if (!edgeMap.has(key)) {
      edgeMap.set(key, { id: key, source, target, relation, dateKey });
    }
  };

  // Count tag frequencies so meaningful shared concepts become Theme nodes
  const tagOccurrences = new Map<string, MemoryEntry[]>();
  for (const m of activeMemories) {
    for (const tag of m.tags) {
      const normalized = tag.toLowerCase();
      if (IGNORED_TAGS.has(normalized)) continue;
      const list = tagOccurrences.get(normalized) ?? [];
      list.push(m);
      tagOccurrences.set(normalized, list);
    }
  }

  // 1. Add memory / idea / decision / ambition nodes
  for (const m of activeMemories) {
    const cleanTitle = m.title.includes('—')
      ? m.title.split('—').slice(1).join('—').trim()
      : m.title.trim();

    nodeMap.set(m.id, {
      id: m.id,
      label: cleanTitle,
      type: categoryToNodeType(m.category),
      dateKey: m.dateKey,
      chapter: m.chapter,
      weight: m.importance + 1,
      memoryId: m.id,
      summary: m.summary,
      tags: m.tags,
    });

    // 2. Connect People nodes
    for (const speaker of m.speakers) {
      const clean = speaker.trim();
      if (!clean || clean.toLowerCase() === 'you' || clean.includes('Background')) continue;
      const personId = `person:${clean.toLowerCase()}`;
      const existing = nodeMap.get(personId);
      if (!existing) {
        nodeMap.set(personId, {
          id: personId,
          label: clean,
          type: 'person',
          dateKey: m.dateKey,
          weight: 2,
          summary: `Appears in conversations starting ${m.dateKey}.`,
        });
      } else {
        existing.weight += 1;
        if (m.dateKey < existing.dateKey) existing.dateKey = m.dateKey;
      }
      addEdge(personId, m.id, 'participated_in', m.dateKey);
    }

    // 3. Explicit evolutionary / causal links between memories
    for (const linkedId of m.linkedMemoryIds ?? []) {
      if (activeMemories.some((other) => other.id === linkedId)) {
        addEdge(linkedId, m.id, 'evolved_into', m.dateKey);
      }
    }
  }

  // 4. Promote meaningful themes (tags appearing in >= 2 memories, or top domain concepts)
  for (const [tag, list] of tagOccurrences.entries()) {
    if (list.length < 2) continue;
    const themeId = `theme:${tag}`;
    const earliest = list.map((x) => x.dateKey).sort()[0];
    nodeMap.set(themeId, {
      id: themeId,
      label: `#${tag}`,
      type: 'theme',
      dateKey: earliest,
      weight: list.length + 1,
      summary: `Recurring theme connecting ${list.length} memories from ${earliest} to ${list[list.length - 1].dateKey}.`,
    });
    for (const m of list) {
      addEdge(m.id, themeId, 'tagged_with', m.dateKey);
    }
  }

  // 5. Update node weights from actual edge degree
  const degree = new Map<string, number>();
  for (const e of edgeMap.values()) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }
  for (const node of nodeMap.values()) {
    node.weight = Math.max(1, degree.get(node.id) ?? 1);
  }

  const dates = activeMemories.map((m) => m.dateKey).sort();
  const chapters = Array.from(
    new Set(activeMemories.map((m) => m.chapter).filter(Boolean) as string[])
  );

  return {
    nodes: Array.from(nodeMap.values()),
    edges: Array.from(edgeMap.values()),
    chapters,
    earliestDate: dates[0] ?? new Date().toISOString().slice(0, 10),
    latestDate: dates[dates.length - 1] ?? new Date().toISOString().slice(0, 10),
  };
}

export interface EvolutionStats {
  totalNodes: number;
  totalConnections: number;
  chapters: Array<{
    name: string;
    count: number;
    dateRange: string;
    memories: MemoryEntry[];
  }>;
  topThemes: Array<{ tag: string; count: number; earliest: string; latest: string }>;
  peopleNetwork: Array<{
    name: string;
    interactions: number;
    openCommitments: number;
    latestDate: string;
    topics: string[];
  }>;
  consistentAmbitions: MemoryEntry[];
  philosophyShifts: Array<{ earlier: MemoryEntry; later: MemoryEntry; theme: string }>;
}

export function computePersonalEvolution(
  memories: MemoryEntry[],
  commitments: CommitmentItem[]
): EvolutionStats {
  const active = memories
    .filter((m) => m.category !== 'backlog')
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const graph = buildKnowledgeGraph(active);

  // Group chapters
  const chapterMap = new Map<string, MemoryEntry[]>();
  for (const m of active) {
    const ch = m.chapter || `${m.dateKey.slice(0, 4)} · Life Log`;
    const arr = chapterMap.get(ch) ?? [];
    arr.push(m);
    chapterMap.set(ch, arr);
  }
  const chapters = Array.from(chapterMap.entries()).map(([name, list]) => {
    const sorted = [...list].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    const first = sorted[0]?.dateKey.slice(0, 7) ?? '';
    const last = sorted[sorted.length - 1]?.dateKey.slice(0, 7) ?? '';
    return {
      name,
      count: list.length,
      dateRange: first === last ? first : `${first} – ${last}`,
      memories: sorted.reverse(),
    };
  });

  // Top themes over time
  const themeBuckets = new Map<string, string[]>();
  for (const m of active) {
    for (const t of m.tags) {
      const clean = t.toLowerCase();
      if (IGNORED_TAGS.has(clean)) continue;
      const arr = themeBuckets.get(clean) ?? [];
      arr.push(m.dateKey);
      themeBuckets.set(clean, arr);
    }
  }
  const topThemes = Array.from(themeBuckets.entries())
    .map(([tag, dates]) => {
      const sorted = [...dates].sort();
      return {
        tag,
        count: dates.length,
        earliest: sorted[0],
        latest: sorted[sorted.length - 1],
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // People relationship constellation
  const peopleMap = new Map<
    string,
    { interactions: number; latestDate: string; topics: Set<string> }
  >();
  for (const m of active) {
    for (const s of m.speakers) {
      const name = s.trim();
      if (!name || name.toLowerCase() === 'you' || name.includes('Background')) continue;
      const prev = peopleMap.get(name) ?? {
        interactions: 0,
        latestDate: m.dateKey,
        topics: new Set<string>(),
      };
      prev.interactions += 1;
      if (m.dateKey > prev.latestDate) prev.latestDate = m.dateKey;
      m.tags.forEach((t) => {
        if (!IGNORED_TAGS.has(t)) prev.topics.add(t);
      });
      peopleMap.set(name, prev);
    }
  }
  const peopleNetwork = Array.from(peopleMap.entries())
    .map(([name, data]) => ({
      name,
      interactions: data.interactions,
      openCommitments: commitments.filter(
        (c) => !c.completed && c.person?.toLowerCase() === name.toLowerCase()
      ).length,
      latestDate: data.latestDate,
      topics: Array.from(data.topics).slice(0, 3),
    }))
    .sort((a, b) => b.interactions - a.interactions);

  const consistentAmbitions = active
    .filter((m) => m.category === 'ambition' || m.tags.includes('ambition'))
    .reverse();

  // Detect philosophy/belief evolution pairs (linked memories where earlier is reflection/decision and later refines it)
  const philosophyShifts: EvolutionStats['philosophyShifts'] = [];
  for (const later of active) {
    for (const earlierId of later.linkedMemoryIds ?? []) {
      const earlier = active.find((m) => m.id === earlierId);
      if (
        earlier &&
        earlier.dateKey.slice(0, 4) !== later.dateKey.slice(0, 4)
      ) {
        const sharedTag =
          later.tags.find((t) => earlier.tags.includes(t) && !IGNORED_TAGS.has(t)) ||
          'perspective';
        philosophyShifts.push({ earlier, later, theme: sharedTag });
      }
    }
  }

  return {
    totalNodes: graph.nodes.length,
    totalConnections: graph.edges.length,
    chapters: chapters.reverse(),
    topThemes,
    peopleNetwork,
    consistentAmbitions,
    philosophyShifts: philosophyShifts.slice(0, 3),
  };
}
