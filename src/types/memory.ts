export type MemoryCategory =
  | 'conversation'
  | 'idea'
  | 'decision'
  | 'commitment'
  | 'reflection'
  | 'backlog';

export type MemorySource =
  | 'ambient-mic'
  | 'quick-note'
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
  title: string;
  summary: string;
  rawTranscript: string;
  deepBacklogNotes?: string; // Detailed/low-signal context archived separately
  category: MemoryCategory;
  source: MemorySource;
  speakers: string[];
  tags: string[];
  sentiment: 'positive' | 'neutral' | 'reflective' | 'tense';
  importance: 1 | 2 | 3; // 3 = significant moment, 2 = notable, 1 = backlog/low-signal
  durationSec: number;
  redactions: RedactionEvent[];
  syncedTo: string[]; // e.g., ['obsidian', 'google-keep', 'notion']
}

export interface CommitmentItem {
  id: string;
  text: string;
  completed: boolean;
  dueLabel?: string;
  dueDate?: string; // YYYY-MM-DD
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
  vadSensitivity: number; // 0.1 to 0.9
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

export interface VaultState {
  memories: MemoryEntry[];
  commitments: CommitmentItem[];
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
  kind: 'pattern' | 'contradiction' | 'unacted-decision' | 'recurring-theme';
  title: string;
  detail: string;
  relatedMemoryIds: string[];
}
