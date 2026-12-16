import { NextRequest, NextResponse } from 'next/server';
import { processTranscriptLocally, semanticSearchMemories } from '@/lib/intelligence';
import {
  appendMemoryToServer,
  getServerSnapshot,
  sanitizeMemoryForAgent,
  updateServerSnapshot,
} from '@/lib/mcpStore';
import { createInitialVaultState } from '@/lib/seedData';
import { CommitmentItem, MemoryEntry, PrivacySettings } from '@/types/memory';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const query = searchParams.get('q')?.trim();
  const snapshot = getServerSnapshot();
  const perms = snapshot.mcpPermissions;

  if (query) {
    const matches = semanticSearchMemories(query, snapshot.memories, 8).map(({ memory, score }) => ({
      score: Number(score.toFixed(3)),
      ...sanitizeMemoryForAgent(memory, perms),
    }));
    return NextResponse.json({
      query,
      syncedAt: snapshot.syncedAt,
      results: matches,
    });
  }

  return NextResponse.json({
    syncedAt: snapshot.syncedAt,
    permissions: perms,
    counts: {
      memories: snapshot.memories.length,
      openCommitments: snapshot.commitments.filter((c) => !c.completed).length,
    },
    memories: snapshot.memories
      .filter((m) => m.category !== 'backlog')
      .map((m) => sanitizeMemoryForAgent(m, perms)),
    commitments: perms.shareCommitments ? snapshot.commitments : [],
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Mode 1: Sync local vault snapshot to the live MCP / REST bridge (explicit user opt-in)
    if (body?.action === 'sync_snapshot') {
      const updated = updateServerSnapshot({
        memories: Array.isArray(body.memories) ? (body.memories as MemoryEntry[]) : undefined,
        commitments: Array.isArray(body.commitments)
          ? (body.commitments as CommitmentItem[])
          : undefined,
        mcpPermissions: body.mcpPermissions as PrivacySettings['mcpPermissions'] | undefined,
      });

      return NextResponse.json({
        ok: true,
        syncedAt: updated.syncedAt,
        memoriesCount: updated.memories.length,
        commitmentsCount: updated.commitments.length,
      });
    }

    // Mode 2: External webhook ingestion (e.g., iOS Shortcuts, Android Tasker, Google Apps Script)
    if (typeof body?.text === 'string' && body.text.trim()) {
      const defaultPrivacy = createInitialVaultState().privacy;
      const { memory, extractedCommitments } = processTranscriptLocally(body.text, defaultPrivacy, {
        source: 'api-ingest',
        customTitle: typeof body.title === 'string' ? body.title : undefined,
      });
      appendMemoryToServer(memory, extractedCommitments);

      return NextResponse.json(
        {
          ok: true,
          memory,
          extractedCommitments,
        },
        { status: 201 }
      );
    }

    return NextResponse.json(
      { ok: false, error: 'Provide either action="sync_snapshot" or a non-empty text field.' },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Invalid request payload' },
      { status: 400 }
    );
  }
}
