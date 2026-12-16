import { CommitmentItem, MemoryEntry, PrivacySettings } from '@/types/memory';
import { createInitialVaultState } from './seedData';

interface ServerVaultSnapshot {
  memories: MemoryEntry[];
  commitments: CommitmentItem[];
  mcpPermissions: PrivacySettings['mcpPermissions'];
  syncedAt: string;
}

const globalForMcp = globalThis as unknown as {
  __mnemosMcpSnapshot?: ServerVaultSnapshot;
};

export function getServerSnapshot(): ServerVaultSnapshot {
  if (!globalForMcp.__mnemosMcpSnapshot) {
    const seed = createInitialVaultState();
    globalForMcp.__mnemosMcpSnapshot = {
      memories: seed.memories,
      commitments: seed.commitments,
      mcpPermissions: seed.privacy.mcpPermissions,
      syncedAt: new Date().toISOString(),
    };
  }
  return globalForMcp.__mnemosMcpSnapshot;
}

export function updateServerSnapshot(partial: Partial<ServerVaultSnapshot>): ServerVaultSnapshot {
  const current = getServerSnapshot();
  const next: ServerVaultSnapshot = {
    memories: partial.memories ?? current.memories,
    commitments: partial.commitments ?? current.commitments,
    mcpPermissions: partial.mcpPermissions ?? current.mcpPermissions,
    syncedAt: new Date().toISOString(),
  };
  globalForMcp.__mnemosMcpSnapshot = next;
  return next;
}

export function appendMemoryToServer(memory: MemoryEntry, commitments?: CommitmentItem[]): ServerVaultSnapshot {
  const current = getServerSnapshot();
  return updateServerSnapshot({
    memories: [memory, ...current.memories.filter((m) => m.id !== memory.id)],
    commitments: commitments ? [...commitments, ...current.commitments] : current.commitments,
  });
}

export function sanitizeMemoryForAgent(
  memory: MemoryEntry,
  permissions: PrivacySettings['mcpPermissions']
) {
  return {
    id: memory.id,
    date: memory.dateKey,
    time: memory.timeLabel,
    title: memory.title,
    category: memory.category,
    summary: memory.summary,
    speakers: memory.speakers,
    tags: memory.tags,
    rawTranscript: permissions.shareRawTranscripts
      ? memory.rawTranscript
      : '[Withheld by Mnemos Privacy Policy — raw transcripts disabled for external AI agents]',
  };
}
