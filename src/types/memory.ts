export type MemoryCategory =
  | 'conversation'
  | 'idea'
  | 'decision'
  | 'commitment'
  | 'reflection'
  | 'ambition'
  | 'backlog';

export type MemorySource =
  | 'ambient-mic'
  | 'quick-note'
  | 'unspoken-thought'
  | 'simulated'
  | 'google-keep-import'
  | 'obsidian-import'
  | 'api-ingest';

export interface RedactionEvent {
  type: 'email' | 'phone' | 'card' | 'pin' | 'custom';
  originalLength: number;
  placeholder: string;
}

export interface MemoryEntry {
  id: string;
  timestamp: string; // ISO 8601
  dateKey: string; // YYYY-MM-DD
  timeLabel: string; // HH:mm
  chapter?: string; // e.g., "2024 · Foundations", "2025 · Builder Era", "Present"
  title: string;
  summary: string;
  rawTranscript: string;
  deepBacklogNotes?: string;
  category: MemoryCategory;
  source: MemorySource;
  speakers: string[];
  tags: string[];
  linkedMemoryIds?: string[]; // Explicit evolutionary/causal links
  sentiment: 'positive' | 'neutral' | 'reflective' | 'tense';
  importance: 1 | 2 | 3;
  durationSec: number;
  redactions: RedactionEvent[];
  syncedTo: string[];
}

export interface CommitmentItem {
  id: string;
  text: string;
  completed: boolean;
  dueLabel?: string;
  dueDate?: string;
  sourceMemoryId?: string;
  createdAt: string;
  person?: string;
  syncedTo?: string[];
}

export interface PrivacySettings {
  localOnlyMode: boolean;
  autoRedactPII: boolean;
  customRedactTerms: string[];
  filterBackgroundNoise: boolean;
  vadSensitivity: number;
  consentIndicator: boolean;
  passphraseProtected: boolean;
  mcpPermissions: {
    shareDailySummaries: boolean;
    shareCommitments: boolean;
    shareIdeasAndDecisions: boolean;
    shareRawTranscripts: boolean;
  };
  byokProvider: 'local' | 'gemini' | 'openai';
  byokApiKey: string;
}

export interface ConnectorState {
  obsidian: {
    vaultName: string;
    dailyFolder: string;
    connectedFolderName: string | null;
    lastSyncAt: string | null;
    autoWikilinks: boolean;
  };
  googleKeep: {
    connected: boolean;
    appsScriptWebhookUrl: string;
    lastSyncAt: string | null;
    importedCount: number;
  };
  notion: {
    connected: boolean;
    apiToken: string;
    databaseId: string;
    lastSyncAt: string | null;
  };
  mcp: {
    enabled: boolean;
    apiToken: string;
    lastBridgeSyncAt: string | null;
  };
}

export interface DecisionCapsule {
  id: string;
  title: string;
  decisionText: string;
  expectedOutcome: string;
  sealedAt: string; // YYYY-MM-DD
  unlockAt: string; // YYYY-MM-DD
  horizonDays: 30 | 90 | 365;
  status: 'sealed' | 'ready' | 'reviewed';
  actualOutcome?: 'worked' | 'mixed' | 'changed_mind';
  reflectionNote?: string;
  sourceMemoryId?: string;
}

export interface VaultState {
  memories: MemoryEntry[];
  commitments: CommitmentItem[];
  capsules?: DecisionCapsule[];
  privacy: PrivacySettings;
  connectors: ConnectorState;
  createdAt: string;
  updatedAt: string;
}

export interface AskMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citedMemoryIds?: string[];
  timestamp: string;
  engine?: 'local' | 'gemini' | 'openai';
}

export interface BehavioralInsight {
  id: string;
  kind: 'pattern' | 'contradiction' | 'unacted-decision' | 'recurring-theme' | 'evolution';
  title: string;
  detail: string;
  relatedMemoryIds: string[];
}

export type GraphNodeType =
  | 'memory'
  | 'person'
  | 'idea'
  | 'decision'
  | 'ambition'
  | 'theme';

export interface GraphNode {
  id: string;
  label: string;
  type: GraphNodeType;
  dateKey: string;
  chapter?: string;
  weight: number; // connection count / prominence
  memoryId?: string;
  summary?: string;
  tags?: string[];
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  relation: 'participated_in' | 'tagged_with' | 'evolved_into' | 'shared_context';
  dateKey: string;
}

export interface KnowledgeGraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  chapters: string[];
  earliestDate: string;
  latestDate: string;
}
