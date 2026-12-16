import { NextRequest, NextResponse } from 'next/server';
import { buildKnowledgeGraph } from '@/lib/graph';
import {
  analyzeBehavioralInsights,
  processTranscriptLocally,
  semanticSearchMemories,
} from '@/lib/intelligence';
import {
  appendMemoryToServer,
  getServerSnapshot,
  sanitizeMemoryForAgent,
} from '@/lib/mcpStore';
import { createInitialVaultState } from '@/lib/seedData';

const MCP_TOOLS = [
  {
    name: 'get_daily_recap',
    description:
      'Retrieve the user’s privacy-filtered daily life recap, significant moments, and open commitments for a given date (YYYY-MM-DD, defaults to today).',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'ISO date YYYY-MM-DD (optional)' },
      },
    },
  },
  {
    name: 'get_knowledge_graph',
    description:
      'Retrieve the user’s interconnected personal knowledge graph (nodes for experiences, people, ideas, decisions, ambitions, and themes, plus causal and relational edges).',
    inputSchema: {
      type: 'object',
      properties: {
        throughDate: { type: 'string', description: 'Optional YYYY-MM-DD cutoff to inspect historical graph state' },
      },
    },
  },
  {
    name: 'search_memories',
    description:
      'Semantically search the user’s Personal Memory Vault for conversations, ideas, decisions, or commitments.',
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: {
        query: { type: 'string', description: 'Natural language search query' },
        limit: { type: 'number', description: 'Max memories to return (default 5)' },
      },
    },
  },
  {
    name: 'list_commitments',
    description: 'List pending or completed personal commitments extracted from conversations.',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['open', 'completed', 'all'],
          description: 'Filter commitments by status',
        },
      },
    },
  },
  {
    name: 'get_behavioral_insights',
    description:
      'Analyze recurring themes, unacted decisions, and contradictions between stated goals and recorded actions.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'ingest_memory',
    description:
      'Ingest a new note, conversation transcript, or voice debrief into Recall with automatic PII redaction and commitment extraction.',
    inputSchema: {
      type: 'object',
      required: ['text'],
      properties: {
        text: { type: 'string', description: 'Transcript or note body' },
        title: { type: 'string', description: 'Optional custom title' },
      },
    },
  },
];

export async function GET() {
  const snapshot = getServerSnapshot();
  return NextResponse.json({
    protocol: 'model-context-protocol',
    protocolVersion: '2025-03-26',
    server: {
      name: 'recall-personal-memory',
      version: '1.0.0',
      description: 'Recall — Private Personal Memory MCP Server for ChatGPT, Claude, Gemini, and personal AI agents.',
    },
    endpoint: '/api/mcp',
    transport: 'streamable-http-jsonrpc',
    permissions: snapshot.mcpPermissions,
    syncedAt: snapshot.syncedAt,
    tools: MCP_TOOLS,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { jsonrpc = '2.0', id = null, method, params = {} } = body ?? {};

    if (method === 'initialize') {
      return NextResponse.json({
        jsonrpc,
        id,
        result: {
          protocolVersion: '2025-03-26',
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: {
            name: 'recall-personal-memory',
            version: '1.0.0',
          },
        },
      });
    }

    if (method === 'tools/list') {
      return NextResponse.json({
        jsonrpc,
        id,
        result: { tools: MCP_TOOLS },
      });
    }

    if (method === 'tools/call') {
      const toolName = params?.name as string;
      const args = (params?.arguments ?? {}) as Record<string, unknown>;
      const snapshot = getServerSnapshot();
      const perms = snapshot.mcpPermissions;

      if (toolName === 'get_daily_recap') {
        if (!perms.shareDailySummaries) {
          return NextResponse.json({
            jsonrpc,
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    blocked: true,
                    reason: 'Daily summaries sharing is disabled in Mnemos Privacy Settings.',
                  }),
                },
              ],
            },
          });
        }
        const targetDate =
          typeof args.date === 'string' && args.date
            ? args.date
            : snapshot.memories[0]?.dateKey ?? new Date().toISOString().slice(0, 10);
        const dayMemories = snapshot.memories
          .filter((m) => m.dateKey === targetDate && m.category !== 'backlog')
          .map((m) => sanitizeMemoryForAgent(m, perms));
        const openCommitments = perms.shareCommitments
          ? snapshot.commitments.filter((c) => !c.completed)
          : [];

        return NextResponse.json({
          jsonrpc,
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    date: targetDate,
                    stats: {
                      significantMoments: dayMemories.length,
                      ideas: dayMemories.filter((m) => m.category === 'idea').length,
                      openCommitments: openCommitments.length,
                    },
                    moments: dayMemories,
                    openCommitments,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      if (toolName === 'get_knowledge_graph') {
        if (!perms.shareDailySummaries) {
          return NextResponse.json({
            jsonrpc,
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    blocked: true,
                    reason: 'Knowledge graph sharing is disabled in Recall Privacy Settings.',
                  }),
                },
              ],
            },
          });
        }
        const throughDate = typeof args.throughDate === 'string' ? args.throughDate : undefined;
        const graph = buildKnowledgeGraph(snapshot.memories, throughDate);
        return NextResponse.json({
          jsonrpc,
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(graph, null, 2) }],
          },
        });
      }

      if (toolName === 'search_memories') {
        const query = String(args.query ?? '').trim();
        const limit = typeof args.limit === 'number' ? Math.min(20, Math.max(1, args.limit)) : 5;
        const allowed = snapshot.memories.filter((m) => {
          if (m.category === 'backlog') return false;
          if ((m.category === 'idea' || m.category === 'decision') && !perms.shareIdeasAndDecisions) {
            return false;
          }
          return perms.shareDailySummaries;
        });

        const hits = semanticSearchMemories(query, allowed, limit).map(({ memory, score }) => ({
          relevance: Number(score.toFixed(3)),
          ...sanitizeMemoryForAgent(memory, perms),
        }));

        return NextResponse.json({
          jsonrpc,
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify({ query, matches: hits }, null, 2),
              },
            ],
          },
        });
      }

      if (toolName === 'list_commitments') {
        if (!perms.shareCommitments) {
          return NextResponse.json({
            jsonrpc,
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    blocked: true,
                    reason: 'Commitments sharing is disabled in Mnemos Privacy Settings.',
                  }),
                },
              ],
            },
          });
        }
        const status = (args.status as string) || 'open';
        const filtered = snapshot.commitments.filter((c) =>
          status === 'all' ? true : status === 'completed' ? c.completed : !c.completed
        );
        return NextResponse.json({
          jsonrpc,
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify({ status, commitments: filtered }, null, 2) }],
          },
        });
      }

      if (toolName === 'get_behavioral_insights') {
        const insights = analyzeBehavioralInsights(snapshot.memories, snapshot.commitments);
        return NextResponse.json({
          jsonrpc,
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify({ insights }, null, 2) }],
          },
        });
      }

      if (toolName === 'ingest_memory') {
        const text = String(args.text ?? '').trim();
        if (!text) {
          return NextResponse.json(
            { jsonrpc, id, error: { code: -32602, message: 'text is required' } },
            { status: 400 }
          );
        }
        const defaultPrivacy = createInitialVaultState().privacy;
        const { memory, extractedCommitments } = processTranscriptLocally(text, defaultPrivacy, {
          source: 'api-ingest',
          customTitle: typeof args.title === 'string' ? args.title : undefined,
        });
        appendMemoryToServer(memory, extractedCommitments);
        return NextResponse.json({
          jsonrpc,
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    ingested: true,
                    memory: sanitizeMemoryForAgent(memory, perms),
                    extractedCommitments,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      return NextResponse.json(
        { jsonrpc, id, error: { code: -32601, message: `Unknown MCP tool: ${toolName}` } },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { jsonrpc, id, error: { code: -32601, message: `Unsupported MCP method: ${method}` } },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32700,
          message: error instanceof Error ? error.message : 'Invalid JSON-RPC payload',
        },
      },
      { status: 400 }
    );
  }
}
