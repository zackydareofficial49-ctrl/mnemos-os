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
    {
      id: 'mem-today-0915',
      timestamp: makeIso(0, '09:15'),
      dateKey: today,
      timeLabel: '09:15',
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
      tags: ['client', 'design', 'proposal', 'architecture'],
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
      title: 'Business opportunity — API partnership lunch',
      summary:
        'Potential B2B API partnership discussed over lunch. Partner team wants usage-based pricing tiers and OpenAPI technical documentation before their Monday architecture review.',
      rawTranscript:
        'Tunde: If your webhook ingestion and semantic search endpoints can handle 50k events a day per workspace, we would rather license your API than spend two quarters building it in-house.\nYou: We already have clean REST and MCP schemas. Let me follow up with our volume pricing tiers and technical documentation before Monday.\nTunde: Send it to [REDACTED_EMAIL] and copy our CTO.',
      deepBacklogNotes:
        'Lunch order details, brief discussion on regional cloud latency and Lagos fiber reliability.',
      category: 'conversation',
      source: 'ambient-mic',
      speakers: ['You', 'Tunde'],
      tags: ['business', 'partnership', 'api', 'pricing'],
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
      title: 'New product idea — Privacy-first Personal Memory OS',
      summary:
        'Conceived a hardware-independent ambient AI personal memory layer that listens locally, filters low-signal noise into a deep backlog, and connects to Obsidian, Google Keep, and AI agents via MCP.',
      rawTranscript:
        'You (voice memo): People want their AI assistant to actually know their day without handing raw lifetime audio to Big Tech. Build a Personal Memory OS — local encryption, automatic daily review at 9pm, full transcript backlog only when needed, plus plug-and-play bridges into Obsidian, Google Keep, ChatGPT, Claude, and Gemini via MCP. Privacy is the core feature, not an upsell.',
      deepBacklogNotes:
        'Competitor notes mentioned: Omi AI ($129 hardware), Bee AI (acquired by Amazon), Limitless AI (acquired by Meta), Plaud AI (meeting-focused).',
      category: 'idea',
      source: 'ambient-mic',
      speakers: ['You'],
      tags: ['product-idea', 'ambient-ai', 'privacy', 'mcp', 'obsidian'],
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
      title: 'Architecture decision — Local-first AES-GCM before cloud sync',
      summary:
        'Decided all memories must encrypt on-device using AES-256-GCM before any optional cloud sync or agent bridge export. Zero plaintext audio leaves the device.',
      rawTranscript:
        'You: Even if we add multi-device sync later, the server should only ever see opaque ciphertext blobs. And for AI agents, users should toggle exactly what leaves the vault — summaries and commitments yes, raw audio transcripts off by default.',
      category: 'decision',
      source: 'quick-note',
      speakers: ['You'],
      tags: ['security', 'encryption', 'architecture', 'privacy'],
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
      title: 'Filtered ambient audio — Commute podcast & cafe chatter',
      summary:
        'Low-signal ambient speech automatically routed to the Deep Backlog. Detected media audio (podcast on distributed databases) and background espresso machine noise.',
      rawTranscript:
        '[Media audio detected] ...when designing CRDTs for offline-first mobile apps, conflict resolution matters most on nested lists... [Cafe background speech filtered]',
      deepBacklogNotes:
        'Auto-classified as media/background noise by Silero-style VAD energy profile. Preserved in searchable backlog without cluttering your daily recap.',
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
    {
      id: 'mem-2d-ago',
      timestamp: makeIso(2, '19:45'),
      dateKey: twoDaysAgo,
      timeLabel: '19:45',
      title: 'Evening reflection — Context switching & notification fatigue',
      summary:
        'Noted frustration for the third time this month about fragmented notes scattered across voice memos, WhatsApp self-chats, and Google Keep.',
      rawTranscript:
        'You: I keep losing track of great ideas because half of them are in WhatsApp messages to myself, some are in Google Keep, and the long ones end up in Obsidian three days later. Also I promised myself I would stop checking Slack after 8pm, yet I just replied to three threads.',
      category: 'reflection',
      source: 'ambient-mic',
      speakers: ['You'],
      tags: ['reflection', 'focus', 'habits', 'google-keep', 'obsidian'],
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
      title: 'Business idea — Offline voice CRM for field sales teams',
      summary:
        'Brainstormed a lightweight voice-first CRM update tool that turns post-meeting car debriefs into structured deal notes without manual typing.',
      rawTranscript:
        'David: Nobody in field sales updates Salesforce on time. If they could just talk for 90 seconds after walking out of a client office and have it extract deal size, blockers, and next follow-up date, teams would pay $25 a seat.\nYou: That actually shares the exact same local transcription and structured extraction pipeline.',
      category: 'idea',
      source: 'ambient-mic',
      speakers: ['You', 'David'],
      tags: ['business-idea', 'voice-crm', 'b2b', 'saas'],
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
      title: 'Decision — Block Tuesday & Thursday mornings for deep work',
      summary:
        'Committed to keeping Tuesday and Thursday 08:00–12:00 completely free of meetings and calls to accelerate product shipping.',
      rawTranscript:
        'You: I am tired of constant context switching killing my build momentum. Starting next week, Tuesday and Thursday mornings are strictly zero-meeting deep work blocks. No exceptions for client check-ins.',
      category: 'decision',
      source: 'quick-note',
      speakers: ['You'],
      tags: ['deep-work', 'goals', 'schedule', 'productivity'],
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
      title: 'Coffee catch-up with Chidi — Mentoring & architecture review promise',
      summary:
        'Promised Chidi to review his fintech startup payment reconciliation architecture and introduce him to two seed-stage angel investors once his deck is updated.',
      rawTranscript:
        'Chidi: Would you mind looking over our ledger reconciliation schema before we go live with our beta merchants?\nYou: Absolutely — I promise I will sit down with your repo and write up notes for you, and once your one-pager is ready I will intro you to Seyi and Kemi from the angel syndicate.',
      category: 'commitment',
      source: 'ambient-mic',
      speakers: ['You', 'Chidi'],
      tags: ['promise', 'mentoring', 'fintech', 'introductions'],
      sentiment: 'positive',
      importance: 3,
      durationSec: 1320,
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
      text: 'Research ambient AI competitors (Omi, Bee, Limitless, Plaud)',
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
      text: 'Enable AES-GCM vault passphrase before cloud backup',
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
        vaultName: 'Personal-OS',
        dailyFolder: 'Daily-Memories',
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
        apiToken: 'mnm_live_local_vault_9a4f7c2e',
        lastBridgeSyncAt: null,
      },
    },
    createdAt: makeIso(21, '09:00'),
    updatedAt: new Date().toISOString(),
  };
}
