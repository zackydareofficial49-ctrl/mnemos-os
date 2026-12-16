'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  GitBranch,
  Maximize2,
  Pause,
  Play,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { buildKnowledgeGraph } from '@/lib/graph';
import { GraphNode, GraphNodeType, MemoryEntry } from '@/types/memory';

interface GraphViewProps {
  memories: MemoryEntry[];
  onOpenMemory: (memoryId: string) => void;
}

interface SimNode extends GraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

const NODE_COLORS: Record<GraphNodeType, { fill: string; label: string }> = {
  ambition: { fill: '#0071E3', label: 'Ambition' },
  idea: { fill: '#FF9500', label: 'Idea' },
  decision: { fill: '#34C759', label: 'Decision' },
  memory: { fill: '#30B0C7', label: 'Experience' },
  person: { fill: '#E5484D', label: 'Person' },
  theme: { fill: '#8E8E93', label: 'Theme' },
};

const FILTER_OPTIONS: Array<{ id: 'all' | GraphNodeType; label: string }> = [
  { id: 'all', label: 'Everything' },
  { id: 'person', label: 'People' },
  { id: 'idea', label: 'Ideas' },
  { id: 'decision', label: 'Decisions' },
  { id: 'ambition', label: 'Ambitions' },
  { id: 'theme', label: 'Themes' },
];

export function GraphView({ memories, onOpenMemory }: GraphViewProps) {
  const uniqueDates = useMemo(() => {
    const dates = Array.from(
      new Set(memories.filter((m) => m.category !== 'backlog').map((m) => m.dateKey))
    ).sort();
    return dates.length > 0 ? dates : [new Date().toISOString().slice(0, 10)];
  }, [memories]);

  const [timeIndex, setTimeIndex] = useState<number>(uniqueDates.length - 1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [filterType, setFilterType] = useState<'all' | GraphNodeType>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('mem-today-1322');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  const clampedIndex = Math.min(timeIndex, uniqueDates.length - 1);
  const activeMaxDate = uniqueDates[clampedIndex];

  const graph = useMemo(
    () => buildKnowledgeGraph(memories, activeMaxDate),
    [memories, activeMaxDate]
  );

  // Playback evolution over time
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setTimeIndex((prev) => {
        if (prev >= uniqueDates.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 850);
    return () => window.clearInterval(timer);
  }, [isPlaying, uniqueDates.length]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simNodesRef = useRef<SimNode[]>([]);
  const draggingRef = useRef<SimNode | null>(null);
  const panRef = useRef({ x: 0, y: 0 });
  const isPanningRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });

  // Sync simulation nodes when graph updates while preserving existing positions
  useEffect(() => {
    const prevMap = new Map<string, SimNode>();
    for (const n of simNodesRef.current) prevMap.set(n.id, n);

    const width = 680;
    const height = 470;
    const cx = width / 2;
    const cy = height / 2;

    simNodesRef.current = graph.nodes.map((node, idx) => {
      const existing = prevMap.get(node.id);
      const radius = Math.min(18, Math.max(7.5, 6.5 + Math.sqrt(node.weight) * 3.1));
      if (existing) {
        return { ...existing, ...node, radius };
      }
      const angle = (idx / Math.max(1, graph.nodes.length)) * Math.PI * 2;
      const ring = node.type === 'theme' ? 95 : node.type === 'person' ? 145 : 185;
      return {
        ...node,
        x: cx + Math.cos(angle) * ring + ((idx % 3) - 1) * 18,
        y: cy + Math.sin(angle) * ring + (((idx + 1) % 3) - 1) * 18,
        vx: 0,
        vy: 0,
        radius,
      };
    });
  }, [graph]);

  // Force-directed animation & Retina canvas draw loop
  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const w = rect.width;
      const h = rect.height;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      const nodes = simNodesRef.current;
      const nodeById = new Map(nodes.map((n) => [n.id, n]));
      const cx = w / 2;
      const cy = h / 2;

      // Physics forces
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (draggingRef.current?.id === a.id) continue;

        // Soft gravity toward center
        a.vx += (cx - a.x) * 0.0022;
        a.vy += (cy - a.y) * 0.0022;

        // Pairwise repulsion
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy + 0.01;
          const dist = Math.sqrt(distSq);
          const minDist = (a.radius + b.radius) * 4.4;
          if (dist < minDist) {
            const force = (minDist - dist) * 0.018;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            a.vx += fx;
            a.vy += fy;
            if (draggingRef.current?.id !== b.id) {
              b.vx -= fx;
              b.vy -= fy;
            }
          }
        }
      }

      // Edge springs
      for (const e of graph.edges) {
        const s = nodeById.get(e.source);
        const t = nodeById.get(e.target);
        if (!s || !t) continue;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const desired = e.relation === 'evolved_into' ? 92 : 76;
        const k = e.relation === 'evolved_into' ? 0.018 : 0.009;
        const f = (dist - desired) * k;
        const fx = (dx / dist) * f;
        const fy = (dy / dist) * f;
        if (draggingRef.current?.id !== s.id) {
          s.vx += fx;
          s.vy += fy;
        }
        if (draggingRef.current?.id !== t.id) {
          t.vx -= fx;
          t.vy -= fy;
        }
      }

      // Integrate with smooth damping
      for (const n of nodes) {
        if (draggingRef.current?.id === n.id) continue;
        n.vx *= 0.84;
        n.vy *= 0.84;
        n.x += n.vx;
        n.y += n.vy;
        n.x = Math.max(36, Math.min(w - 36, n.x));
        n.y = Math.max(36, Math.min(h - 36, n.y));
      }

      // Determine focus neighborhood
      const focusId = hoveredNodeId || selectedNodeId;
      const connectedSet = new Set<string>();
      if (focusId) {
        connectedSet.add(focusId);
        for (const e of graph.edges) {
          if (e.source === focusId) connectedSet.add(e.target);
          if (e.target === focusId) connectedSet.add(e.source);
        }
      }

      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      ctx.translate(cx + panRef.current.x, cy + panRef.current.y);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -cy);

      // Draw edges
      for (const e of graph.edges) {
        const s = nodeById.get(e.source);
        const t = nodeById.get(e.target);
        if (!s || !t) continue;
        const highlighted = focusId && (e.source === focusId || e.target === focusId);
        const dimmed = focusId && !highlighted;

        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);

        if (e.relation === 'evolved_into') {
          ctx.strokeStyle = highlighted
            ? '#0071E3'
            : dimmed
            ? isDark
              ? 'rgba(255,255,255,0.06)'
              : 'rgba(0,0,0,0.05)'
            : isDark
            ? 'rgba(10,132,255,0.55)'
            : 'rgba(0,113,227,0.42)';
          ctx.lineWidth = highlighted ? 2.2 : 1.5;
        } else {
          ctx.strokeStyle = highlighted
            ? isDark
              ? 'rgba(255,255,255,0.48)'
              : 'rgba(29,29,31,0.34)'
            : dimmed
            ? isDark
              ? 'rgba(255,255,255,0.04)'
              : 'rgba(0,0,0,0.04)'
            : isDark
            ? 'rgba(255,255,255,0.14)'
            : 'rgba(29,29,31,0.12)';
          ctx.lineWidth = highlighted ? 1.5 : 1;
        }
        ctx.stroke();
      }

      // Draw nodes & crisp SF labels
      for (const n of nodes) {
        const matchesFilter = filterType === 'all' || n.type === filterType;
        const isFocused = n.id === focusId;
        const isNeighbor = !focusId || connectedSet.has(n.id);
        const alpha = !matchesFilter ? 0.14 : isNeighbor ? 1 : 0.22;

        ctx.save();
        ctx.globalAlpha = alpha;

        // Soft halo for active/selected node
        if (isFocused) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 6, 0, Math.PI * 2);
          ctx.fillStyle = `${NODE_COLORS[n.type].fill}28`;
          ctx.fill();
        }

        // Node circle
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fillStyle = NODE_COLORS[n.type].fill;
        ctx.fill();

        // Crisp specular ring
        ctx.lineWidth = isFocused ? 2.5 : 1.5;
        ctx.strokeStyle = isDark ? '#1C1C1E' : '#FFFFFF';
        ctx.stroke();

        // Label
        if (isFocused || n.weight >= 3 || n.type === 'person' || n.type === 'ambition' || zoom >= 1.15) {
          ctx.font = `${isFocused ? '600 12px' : '500 11px'} -apple-system, BlinkMacSystemFont, Inter, sans-serif`;
          ctx.fillStyle = isDark ? '#F5F5F7' : '#1D1D1F';
          ctx.textAlign = 'center';
          ctx.fillText(
            n.label.length > 26 ? `${n.label.slice(0, 25)}…` : n.label,
            n.x,
            n.y + n.radius + 14
          );
        }

        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [graph, hoveredNodeId, selectedNodeId, filterType, zoom]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - cx - panRef.current.x) / zoom + cx,
      y: (sy - cy - panRef.current.y) / zoom + cy,
    };
  };

  const findNodeAt = (wx: number, wy: number): SimNode | null => {
    for (let i = simNodesRef.current.length - 1; i >= 0; i--) {
      const n = simNodesRef.current[i];
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy <= (n.radius + 7) * (n.radius + 7)) return n;
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(x, y);
    lastMouseRef.current = { x: e.clientX, y: e.clientY };
    if (hit) {
      draggingRef.current = hit;
      setSelectedNodeId(hit.id);
    } else {
      isPanningRef.current = true;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = screenToWorld(e.clientX, e.clientY);
    if (draggingRef.current) {
      draggingRef.current.x = x;
      draggingRef.current.y = y;
      draggingRef.current.vx = 0;
      draggingRef.current.vy = 0;
      return;
    }
    if (isPanningRef.current) {
      panRef.current.x += e.clientX - lastMouseRef.current.x;
      panRef.current.y += e.clientY - lastMouseRef.current.y;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
      return;
    }
    const hit = findNodeAt(x, y);
    setHoveredNodeId(hit ? hit.id : null);
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
    isPanningRef.current = false;
  };

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? graph.nodes[0] ?? null,
    [graph.nodes, selectedNodeId]
  );

  const selectedConnections = useMemo(() => {
    if (!selectedNode) return [];
    const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
    return graph.edges
      .filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
      .map((e) => {
        const otherId = e.source === selectedNode.id ? e.target : e.source;
        return {
          edge: e,
          node: nodeMap.get(otherId),
          direction: e.source === selectedNode.id ? 'out' : 'in',
        };
      })
      .filter((item) => Boolean(item.node));
  }, [graph, selectedNode]);

  return (
    <div>
      <div className="page-header">
        <div>
          <p className="eyebrow">Your Existence, Interconnected</p>
          <h1 className="large-title">Knowledge Graph</h1>
          <p className="page-lead">
            Every conversation, person, idea, decision, and ambition forms a living node. Drag to
            explore, click to trace lineage, or scrub time to watch your life network evolve.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out"
          >
            <ZoomOut size={14} />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setZoom(1);
              panRef.current = { x: 0, y: 0 };
            }}
            aria-label="Reset view"
          >
            <Maximize2 size={14} />
          </button>
        </div>
      </div>

      {/* Node Layer Filter Segmented Control */}
      <div className="segmented-bar" role="tablist" aria-label="Filter graph nodes">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`segmented-btn ${filterType === opt.id ? 'active' : ''}`}
            onClick={() => setFilterType(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="split-main">
        {/* Interactive Canvas Card */}
        <section className="apple-card" style={{ padding: 16 }}>
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: 460,
              borderRadius: 16,
              background: 'var(--bg-fill-tertiary)',
              border: '1px solid var(--separator)',
              overflow: 'hidden',
            }}
          >
            <canvas
              ref={canvasRef}
              id="knowledge-graph-canvas"
              style={{
                width: '100%',
                height: '100%',
                display: 'block',
                cursor: hoveredNodeId ? 'grab' : 'move',
              }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
            />

            {/* Floating Legend Pill */}
            <div
              style={{
                position: 'absolute',
                top: 12,
                left: 12,
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap',
                padding: '6px 12px',
                borderRadius: 999,
                background: 'var(--glass-bg-strong)',
                backdropFilter: 'blur(18px)',
                border: '1px solid var(--glass-border)',
                fontSize: 11.5,
                fontWeight: 600,
              }}
            >
              {(Object.keys(NODE_COLORS) as GraphNodeType[]).map((key) => (
                <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: NODE_COLORS[key].fill,
                    }}
                  />
                  {NODE_COLORS[key].label}
                </span>
              ))}
            </div>

            <div
              style={{
                position: 'absolute',
                bottom: 12,
                right: 12,
                padding: '5px 11px',
                borderRadius: 999,
                background: 'var(--glass-bg-strong)',
                backdropFilter: 'blur(18px)',
                border: '1px solid var(--glass-border)',
                fontSize: 11.5,
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
                color: 'var(--label-secondary)',
              }}
            >
              {graph.nodes.length} nodes · {graph.edges.length} links
            </div>
          </div>

          {/* Time Evolution Scrubber */}
          <div
            style={{
              marginTop: 14,
              padding: '12px 14px',
              borderRadius: 16,
              background: 'var(--bg-fill-tertiary)',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <button
              id="graph-play-evolution"
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                if (isPlaying) {
                  setIsPlaying(false);
                } else {
                  if (clampedIndex >= uniqueDates.length - 1) setTimeIndex(0);
                  setIsPlaying(true);
                }
              }}
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
              {isPlaying ? 'Pause' : 'Play Evolution'}
            </button>

            <div style={{ flex: 1, minWidth: 160 }}>
              <input
                id="graph-time-scrubber"
                type="range"
                min={0}
                max={Math.max(0, uniqueDates.length - 1)}
                value={clampedIndex}
                onChange={(e) => {
                  setIsPlaying(false);
                  setTimeIndex(Number(e.target.value));
                }}
                style={{ width: '100%', accentColor: 'var(--sys-blue)' }}
                aria-label="Scrub knowledge network over time"
              />
            </div>

            <span
              style={{
                fontSize: 12.5,
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
                color: 'var(--label-secondary)',
              }}
            >
              Through {activeMaxDate}
            </span>
          </div>
        </section>

        {/* Node & Lineage Inspector */}
        <aside className="apple-card">
          {!selectedNode ? (
            <p style={{ color: 'var(--label-secondary)', fontSize: 14 }}>
              Select any node in the constellation to inspect its context and relationships.
            </p>
          ) : (
            <div>
              <div className="moment-top" style={{ marginBottom: 10 }}>
                <span
                  className="cat-badge"
                  style={{
                    background: `${NODE_COLORS[selectedNode.type].fill}1F`,
                    color: NODE_COLORS[selectedNode.type].fill,
                  }}
                >
                  {NODE_COLORS[selectedNode.type].label}
                </span>
                <span className="time-pill">{selectedNode.dateKey}</span>
              </div>

              <h2 className="title-2" style={{ marginBottom: 6 }}>
                {selectedNode.label}
              </h2>

              {selectedNode.chapter && (
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--sys-blue)',
                    marginBottom: 8,
                  }}
                >
                  {selectedNode.chapter}
                </div>
              )}

              {selectedNode.summary && (
                <p style={{ fontSize: 14, color: 'var(--label-secondary)', marginTop: 0 }}>
                  {selectedNode.summary}
                </p>
              )}

              {selectedNode.memoryId && (
                <button
                  type="button"
                  className="btn btn-sm btn-tinted"
                  style={{ marginBottom: 16 }}
                  onClick={() => onOpenMemory(selectedNode.memoryId!)}
                >
                  Open Full Memory <ArrowUpRight size={14} />
                </button>
              )}

              <div style={{ paddingTop: 14, borderTop: '1px solid var(--separator)' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: 'var(--label-secondary)',
                    marginBottom: 10,
                  }}
                >
                  <GitBranch size={14} />
                  Connected Nodes ({selectedConnections.length})
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {selectedConnections.map(({ edge, node, direction }) => {
                    if (!node) return null;
                    const relLabel =
                      edge.relation === 'evolved_into'
                        ? direction === 'out'
                          ? 'sparked'
                          : 'originated from'
                        : edge.relation === 'participated_in'
                        ? 'with'
                        : 'theme';

                    return (
                      <button
                        key={edge.id}
                        type="button"
                        className="vault-row"
                        style={{
                          padding: '9px 12px',
                          background: 'var(--bg-fill-tertiary)',
                          marginBottom: 0,
                        }}
                        onClick={() => setSelectedNodeId(node.id)}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 7,
                              fontSize: 13.5,
                              fontWeight: 600,
                              color: 'var(--label-primary)',
                            }}
                          >
                            <span
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                background: NODE_COLORS[node.type].fill,
                                flexShrink: 0,
                              }}
                            />
                            {node.label}
                          </span>
                          <span style={{ fontSize: 11.5, color: 'var(--label-tertiary)' }}>
                            {relLabel}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
