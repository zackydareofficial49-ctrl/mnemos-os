import { CommitmentItem, MemoryEntry, VaultState } from '@/types/memory';

function getRelativeDateKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function makeIso(daysAgo: number, time24: string): string {
  const dateKey = getRelativeDateKey(daysAgo);
  return `${dateKey}T${time24}:00.000Z`;
}

export function createInitialVaultState(): VaultState {
  const today = getRelativeDateKey(0);
  const twoDaysAgo = getRelativeDateKey(2);
  const fiveDaysAgo = getRelativeDateKey(5);
  const twelveDaysAgo = getRelativeDateKey(12);
  const twentyOneDaysAgo = getRelativeDateKey(21);

  const memories: MemoryEntry[] = [
    // TODAY — Present Chapter
    {
      id: 'mem-today-0915',
      timestamp: makeIso(0, '09:15'),
      dateKey: today,
      timeLabel: '09:15',
      chapter: '2026 · Personal Intelligence',
      title: 'Client discussion — Warm minimalist studio concept',
      summary:
        'Client strongly prefers warm minimalist interiors with natural limestone, matte oak, and concealed acoustic paneling. Requested a revised proposal and budget breakdown by Friday.',
      rawTranscript:
        'Amara: We loved the spatial flow in draft two, especially the reading alcove, though the cool grey terrazzo felt a bit clinical. We lean much more toward warm minimalist interiors — travertine, brushed bronze, matte white oak.\nYou: Got it. I will strip out the cool slate palette, rework the material board around warm alabaster and limestone, and send the revised proposal over by Friday afternoon.\nAmara: Perfect. Also let us keep lighting soft and indirect.',
      deepBacklogNotes:
        'Side chatter about coffee roasters in Victoria Island, parking wait times (12 mins), and contractor availability in late January.',
      category: 'conversation',
      source: 'ambient-mic',
      speakers: ['You', 'Amara'],
      tags: ['client', 'design', 'minimalism', 'craft'],
      linkedMemoryIds: ['mem-2024-craft'],
      sentiment: 'positive',
      importance: 3,
      durationSec: 1140,
      redactions: [],
      syncedTo: ['obsidian'],
    },
    {
      id: 'mem-today-1240',
      timestamp: makeIso(0, '12:40'),
      dateKey: today,
      timeLabel: '12:40',
      chapter: '2026 · Personal Intelligence',
      title: 'Business opportunity — API partnership lunch',
      summary:
        'Potential B2B API partnership discussed over lunch. Partner team wants usage-based pricing tiers and OpenAPI technical documentation before their Monday architecture review.',
      rawTranscript:
        'Tunde: If your webhook ingestion and semantic search endpoints can handle 50k events a day per workspace, we would rather license your API than spend two quarters building it in-house.\nYou: We already have clean REST and MCP schemas. Let me follow up with our volume pricing tiers and technical documentation before Monday.\nTunde: Send it to [REDACTED_EMAIL] and copy our CTO.',
      deepBacklogNotes:
        'Lunch order details, brief discussion on regional cloud latency and fiber reliability.',
      category: 'conversation',
      source: 'ambient-mic',
      speakers: ['You', 'Tunde'],
      tags: ['business', 'partnership', 'api', 'pricing'],
      linkedMemoryIds: ['mem-5d-ago'],
      sentiment: 'positive',
      importance: 3,
      durationSec: 1620,
      redactions: [{ type: 'email', originalLength: 24, placeholder: '[REDACTED_EMAIL]' }],
      syncedTo: ['obsidian', 'google-keep'],
    },
    {
      id: 'mem-today-1322',
      timestamp: makeIso(0, '13:22'),
      dateKey: today,
      timeLabel: '13:22',
      chapter: '2026 · Personal Intelligence',
      title: 'Core breakthrough — Existential Knowledge System (Recall)',
      summary:
        'Realized this is not just an AI note-taker — it is a lifelong, interconnected knowledge graph of human existence owned privately by the individual and portable across ChatGPT, Claude, Gemini, and Obsidian.',
      rawTranscript:
        'You (voice memo): Every conversation, experience, idea, decision, and relationship is part of who we become. Instead of repeatedly teaching AI who I am, Recall should turn my lived life into a private, Obsidian-style knowledge graph — connecting people to experiences, experiences to ideas, and ideas to outcomes over decades.',
      deepBacklogNotes:
        'Positioning lines captured: "Your existence, interconnected." · "Your life is data. Make it knowledge."',
      category: 'idea',
      source: 'ambient-mic',
      speakers: ['You'],
      tags: ['ambient-ai', 'privacy', 'knowledge-graph', 'obsidian', 'ambition'],
      linkedMemoryIds: ['mem-2025-origin', 'mem-2d-ago', 'mem-5d-ago'],
      sentiment: 'positive',
      importance: 3,
      durationSec: 420,
      redactions: [],
      syncedTo: ['obsidian', 'google-keep'],
    },
    {
      id: 'mem-today-1610',
      timestamp: makeIso(0, '16:10'),
      dateKey: today,
      timeLabel: '16:10',
      chapter: '2026 · Personal Intelligence',
      title: 'Architecture decision — Local-first AES-GCM before cloud sync',
      summary:
        'Decided all memories must encrypt on-device using AES-256-GCM before any optional cloud sync or agent bridge export. Zero plaintext audio leaves the device.',
      rawTranscript:
        'You: Even if we add multi-device sync later, the server should only ever see opaque ciphertext blobs. And for AI agents, users should toggle exactly what leaves the vault — summaries and graph context yes, raw transcripts off by default.',
      category: 'decision',
      source: 'quick-note',
      speakers: ['You'],
      tags: ['privacy', 'encryption', 'architecture', 'ownership'],
      linkedMemoryIds: ['mem-today-1322', 'mem-2025-ownership'],
      sentiment: 'reflective',
      importance: 2,
      durationSec: 185,
      redactions: [],
      syncedTo: [],
    },
    {
      id: 'mem-today-1735',
      timestamp: makeIso(0, '17:35'),
      dateKey: today,
      timeLabel: '17:35',
      chapter: '2026 · Personal Intelligence',
      title: 'Filtered ambient audio — Commute podcast & cafe chatter',
      summary:
        'Low-signal ambient speech automatically routed to the Deep Backlog. Detected media audio (podcast on distributed databases) and background espresso machine noise.',
      rawTranscript:
        '[Media audio detected] ...when designing CRDTs for offline-first mobile apps, conflict resolution matters most on nested lists... [Cafe background speech filtered]',
      deepBacklogNotes:
        'Auto-classified as media/background noise by VAD energy profile. Preserved in searchable backlog without cluttering your daily recap.',
      category: 'backlog',
      source: 'ambient-mic',
      speakers: ['Media / Background'],
      tags: ['filtered', 'podcast', 'crdt', 'offline-first'],
      sentiment: 'neutral',
      importance: 1,
      durationSec: 890,
      redactions: [],
      syncedTo: [],
    },

    // RECENT WEEKS
    {
      id: 'mem-2d-ago',
      timestamp: makeIso(2, '19:45'),
      dateKey: twoDaysAgo,
      timeLabel: '19:45',
      chapter: '2026 · Personal Intelligence',
      title: 'Unspoken reflection — Fragmented thoughts & digital noise',
      summary:
        'Noted frustration for the third time this month about ideas scattered across voice memos, self-chats, and Google Keep — and breaking my own 8pm offline rule.',
      rawTranscript:
        'You (unspoken reflection): I keep losing track of great ideas because half of them are in self-messages, some are in Google Keep, and the long ones end up in Obsidian three days later. Also I promised myself I would stop checking Slack after 8pm, yet I just replied to three threads.',
      category: 'reflection',
      source: 'unspoken-thought',
      speakers: ['You'],
      tags: ['focus', 'habits', 'google-keep', 'obsidian', 'knowledge-graph'],
      linkedMemoryIds: ['mem-12d-ago'],
      sentiment: 'tense',
      importance: 3,
      durationSec: 260,
      redactions: [],
      syncedTo: ['obsidian'],
    },
    {
      id: 'mem-5d-ago',
      timestamp: makeIso(5, '14:10'),
      dateKey: fiveDaysAgo,
      timeLabel: '14:10',
      chapter: '2026 · Personal Intelligence',
      title: 'Business idea — Offline voice CRM for field teams',
      summary:
        'Brainstormed a voice-first CRM debrief tool with David that converts post-meeting spoken thoughts into structured deal notes, blockers, and follow-ups.',
      rawTranscript:
        'David: Nobody in field sales updates Salesforce on time. If they could just talk for 90 seconds after walking out of a client office and have it extract deal size, blockers, and next follow-up date, teams would pay $25 a seat.\nYou: That actually shares the exact same local transcription and structured extraction pipeline.',
      category: 'idea',
      source: 'ambient-mic',
      speakers: ['You', 'David'],
      tags: ['business', 'ambient-ai', 'voice-crm', 'api'],
      linkedMemoryIds: ['mem-2025-origin'],
      sentiment: 'positive',
      importance: 3,
      durationSec: 740,
      redactions: [],
      syncedTo: ['obsidian'],
    },
    {
      id: 'mem-12d-ago',
      timestamp: makeIso(12, '11:20'),
      dateKey: twelveDaysAgo,
      timeLabel: '11:20',
      chapter: '2026 · Personal Intelligence',
      title: 'Decision — Protect Tuesday & Thursday mornings for deep work',
      summary:
        'Committed to keeping Tuesday and Thursday 08:00–12:00 completely free of meetings to accelerate deep product craftsmanship.',
      rawTranscript:
        'You: I am tired of constant context switching killing my build momentum. Starting next week, Tuesday and Thursday mornings are strictly zero-meeting deep work blocks. No exceptions for routine check-ins.',
      category: 'decision',
      source: 'quick-note',
      speakers: ['You'],
      tags: ['focus', 'deep-work', 'craft', 'habits'],
      linkedMemoryIds: ['mem-2024-hustle'],
      sentiment: 'reflective',
      importance: 3,
      durationSec: 150,
      redactions: [],
      syncedTo: ['google-keep'],
    },
    {
      id: 'mem-21d-ago',
      timestamp: makeIso(21, '16:30'),
      dateKey: twentyOneDaysAgo,
      timeLabel: '16:30',
      chapter: '2026 · Personal Intelligence',
      title: 'Coffee with Chidi — Mentoring & ledger architecture promise',
      summary:
        'Promised Chidi to review his fintech startup payment reconciliation architecture and introduce him to two angel investors once his deck is ready.',
      rawTranscript:
        'Chidi: Would you mind looking over our ledger reconciliation schema before we go live with our beta merchants?\nYou: Absolutely — I promise I will sit down with your repo and write up notes for you, and once your one-pager is ready I will intro you to Seyi and Kemi from the angel syndicate.',
      category: 'commitment',
      source: 'ambient-mic',
      speakers: ['You', 'Chidi'],
      tags: ['mentoring', 'fintech', 'business', 'relationships'],
      sentiment: 'positive',
      importance: 3,
      durationSec: 1320,
      redactions: [],
      syncedTo: ['obsidian'],
    },

    // LONGITUDINAL ARCHIVE — 2025 CHAPTER
    {
      id: 'mem-2025-origin',
      timestamp: '2025-08-14T20:15:00.000Z',
      dateKey: '2025-08-14',
      timeLabel: '20:15',
      chapter: '2025 · Independent Tools',
      title: 'Origin spark — Why do we forget 90% of our best conversations?',
      summary:
        'Late-night walk with Tunde discussing how the sharpest insights happen in passing conversations rather than at a desk — first seed of an always-with-you personal memory layer.',
      rawTranscript:
        'Tunde: Half of our best strategic ideas happen at dinner and vanish by Tuesday morning.\nYou: Imagine if your phone quietly remembered the signal from your conversations and organized it like a personal Wikipedia of your own life.',
      category: 'idea',
      source: 'ambient-mic',
      speakers: ['You', 'Tunde'],
      tags: ['ambient-ai', 'knowledge-graph', 'business', 'origin'],
      linkedMemoryIds: ['mem-2024-ambition'],
      sentiment: 'positive',
      importance: 3,
      durationSec: 640,
      redactions: [],
      syncedTo: ['obsidian'],
    },
    {
      id: 'mem-2025-ownership',
      timestamp: '2025-04-03T10:40:00.000Z',
      dateKey: '2025-04-03',
      timeLabel: '10:40',
      chapter: '2025 · Independent Tools',
      title: 'Philosophy shift — Digital sovereignty over cloud convenience',
      summary:
        'Shifted away from trusting closed SaaS clouds with decades of personal notes. Adopted local-first files, open Markdown, and user-held encryption keys as a core principle.',
      rawTranscript:
        'You (unspoken reflection): Two years ago I did not care where my notes lived as long as search was fast. Watching platforms shut down and train on private data changed my mind completely — your life archive must belong to you in plain portable formats and local encryption.',
      category: 'ambition',
      source: 'unspoken-thought',
      speakers: ['You'],
      tags: ['privacy', 'ownership', 'obsidian', 'ambition'],
      linkedMemoryIds: ['mem-2024-ambition'],
      sentiment: 'reflective',
      importance: 3,
      durationSec: 310,
      redactions: [],
      syncedTo: ['obsidian'],
    },

    // LONGITUDINAL ARCHIVE — 2024 CHAPTER
    {
      id: 'mem-2024-hustle',
      timestamp: '2024-09-18T22:10:00.000Z',
      dateKey: '2024-09-18',
      timeLabel: '22:10',
      chapter: '2024 · Early Foundations',
      title: 'Earlier belief — Speed and constant availability beat calm focus',
      summary:
        'Believed replying to every message within 5 minutes and packing the calendar with back-to-back calls was the fastest way to build momentum.',
      rawTranscript:
        'You (journal note): Right now I think hyper-responsiveness is my biggest advantage. Keeping Slack open all evening and saying yes to every intro call feels exhausting, but maybe that is just the price of growth.',
      category: 'reflection',
      source: 'unspoken-thought',
      speakers: ['You'],
      tags: ['focus', 'habits', 'beliefs'],
      sentiment: 'tense',
      importance: 3,
      durationSec: 210,
      redactions: [],
      syncedTo: [],
    },
    {
      id: 'mem-2024-craft',
      timestamp: '2024-05-11T15:00:00.000Z',
      dateKey: '2024-05-11',
      timeLabel: '15:00',
      chapter: '2024 · Early Foundations',
      title: 'Design principle — Calm tools respect human attention',
      summary:
        'Conversation with Amara on how the best physical spaces and software share the same quality: clarity, warmth, tactile restraint, and zero visual clutter.',
      rawTranscript:
        'Amara: Great architecture never shouts for attention; it makes you feel clearer the moment you step inside.\nYou: That is exactly how software should feel — quiet, effortless, timeless.',
      category: 'conversation',
      source: 'ambient-mic',
      speakers: ['You', 'Amara'],
      tags: ['design', 'craft', 'minimalism', 'relationships'],
      sentiment: 'positive',
      importance: 3,
      durationSec: 840,
      redactions: [],
      syncedTo: ['obsidian'],
    },
    {
      id: 'mem-2024-ambition',
      timestamp: '2024-02-02T08:30:00.000Z',
      dateKey: '2024-02-02',
      timeLabel: '08:30',
      chapter: '2024 · Early Foundations',
      title: 'Long-term ambition — Build enduring tools that amplify human memory',
      summary:
        'Defined a decade-long personal north star: create independent, human-centered technology that helps people think more clearly and remember what truly matters.',
      rawTranscript:
        'You (unspoken reflection): Looking ten years ahead, I do not want to build disposable hype apps. I want to build quiet, enduring personal intelligence tools that help people understand their own lives and make wiser decisions.',
      category: 'ambition',
      source: 'unspoken-thought',
      speakers: ['You'],
      tags: ['ambition', 'ownership', 'craft', 'knowledge-graph'],
      sentiment: 'positive',
      importance: 3,
      durationSec: 280,
      redactions: [],
      syncedTo: ['obsidian'],
    },
  ];

  const commitments: CommitmentItem[] = [
    {
      id: 'com-1',
      text: 'Send revised warm-minimalist design proposal to Amara',
      completed: false,
      dueLabel: 'Friday',
      dueDate: getRelativeDateKey(-2),
      sourceMemoryId: 'mem-today-0915',
      createdAt: makeIso(0, '09:35'),
      person: 'Amara',
      syncedTo: ['obsidian'],
    },
    {
      id: 'com-2',
      text: 'Follow up with Tunde with API pricing tiers & technical docs',
      completed: false,
      dueLabel: 'Before Monday',
      dueDate: getRelativeDateKey(-5),
      sourceMemoryId: 'mem-today-1240',
      createdAt: makeIso(0, '13:05'),
      person: 'Tunde',
      syncedTo: ['google-keep'],
    },
    {
      id: 'com-3',
      text: 'Export interconnected Recall knowledge graph into Obsidian',
      completed: false,
      dueLabel: 'This week',
      dueDate: getRelativeDateKey(-3),
      sourceMemoryId: 'mem-today-1322',
      createdAt: makeIso(0, '13:30'),
      syncedTo: ['obsidian', 'google-keep'],
    },
    {
      id: 'com-4',
      text: 'Review Chidi’s ledger reconciliation schema & make angel intros',
      completed: false,
      dueLabel: 'Promised 3 weeks ago',
      dueDate: getRelativeDateKey(14),
      sourceMemoryId: 'mem-21d-ago',
      createdAt: makeIso(21, '16:55'),
      person: 'Chidi',
      syncedTo: [],
    },
    {
      id: 'com-5',
      text: 'Enable AES-GCM local encryption before external sync',
      completed: true,
      dueLabel: 'Completed today',
      sourceMemoryId: 'mem-today-1610',
      createdAt: makeIso(0, '16:15'),
      syncedTo: ['obsidian'],
    },
  ];

  return {
    memories,
    commitments,
    privacy: {
      localOnlyMode: true,
      autoRedactPII: true,
      customRedactTerms: ['salary', 'passcode', 'bank pin'],
      filterBackgroundNoise: true,
      vadSensitivity: 0.42,
      consentIndicator: true,
      passphraseProtected: false,
      mcpPermissions: {
        shareDailySummaries: true,
        shareCommitments: true,
        shareIdeasAndDecisions: true,
        shareRawTranscripts: false,
      },
      byokProvider: 'local',
      byokApiKey: '',
    },
    connectors: {
      obsidian: {
        vaultName: 'Personal',
        dailyFolder: 'Recall-Daily',
        connectedFolderName: null,
        lastSyncAt: makeIso(0, '13:25'),
        autoWikilinks: true,
      },
      googleKeep: {
        connected: true,
        appsScriptWebhookUrl: '',
        lastSyncAt: makeIso(0, '13:28'),
        importedCount: 0,
      },
      notion: {
        connected: false,
        apiToken: '',
        databaseId: '',
        lastSyncAt: null,
      },
      mcp: {
        enabled: true,
        apiToken: 'rcl_live_local_vault_9a4f7c2e',
        lastBridgeSyncAt: null,
      },
    },
    createdAt: '2024-02-02T08:30:00.000Z',
    updatedAt: new Date().toISOString(),
  };
}
