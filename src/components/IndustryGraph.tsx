"use client";

import { useMemo, useState } from "react";
import { EDGE_KIND_META, type EdgeKind } from "@/data/relations";

export interface GraphNode {
  id: string;
  label: string;
  sub?: string;
  col: number;
  accent: string;
  count?: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  kind: EdgeKind;
}

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** 列标题（产业链图谱的阶段名） */
  columnHeaders?: string[];
  ariaLabel?: string;
}

const NODE_W = 132;
const NODE_H = 46;
const DX = 170;
const DY = 68;
const X0 = 24;
const Y0 = 70;

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** 通用产业链关系图（SVG）：分层列布局 + 有向边；点击节点可高亮其上下游 */
export default function IndustryGraph({ nodes, edges, selectedId, onSelect, columnHeaders, ariaLabel }: Props) {
  const [hoverId, setHoverId] = useState<string | null>(null);

  const layout = useMemo(() => {
    const maxCol = nodes.reduce((m, n) => Math.max(m, n.col), 0);
    const cols: GraphNode[][] = Array.from({ length: maxCol + 1 }, () => []);
    for (const n of nodes) cols[n.col].push(n);
    const pos = new Map<string, { x: number; y: number }>();
    let maxRows = 1;
    cols.forEach((col, ci) => {
      maxRows = Math.max(maxRows, col.length);
      col.forEach((n, ri) => pos.set(n.id, { x: X0 + ci * DX, y: Y0 + ri * DY }));
    });
    return { maxCol, maxRows, pos };
  }, [nodes]);

  const width = X0 * 2 + layout.maxCol * DX + NODE_W;
  const height = Y0 + layout.maxRows * DY + 10;

  const activeId = hoverId ?? selectedId;
  const related = useMemo(() => {
    if (!activeId) return null;
    const edgeIds = new Set<number>();
    const nodeIds = new Set<string>([activeId]);
    edges.forEach((e, i) => {
      if (e.from === activeId || e.to === activeId) {
        edgeIds.add(i);
        nodeIds.add(e.from);
        nodeIds.add(e.to);
      }
    });
    return { edgeIds, nodeIds };
  }, [edges, activeId]);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="thin-scroll h-auto w-full min-w-[820px] select-none"
      role="img"
      aria-label={ariaLabel ?? "行业关系图谱"}
      style={{ fontFamily: "var(--font-stack)" }}
    >
      <defs>
        {(Object.keys(EDGE_KIND_META) as EdgeKind[]).map((kind) => (
          <marker
            key={kind}
            id={`arrow-${kind}`}
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0 1.2 L8.8 5 L0 8.8 z" fill={EDGE_KIND_META[kind].color} />
          </marker>
        ))}
        <marker id="arrow-muted" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M0 1.2 L8.8 5 L0 8.8 z" fill="#b9bfc9" />
        </marker>
      </defs>

      {/* 列标题 */}
      {columnHeaders &&
        columnHeaders.map((h, ci) => (
          <text key={h + ci} x={X0 + ci * DX} y={26} fontSize="12.5" fontWeight="600" fill="var(--ink-1)">
            {h}
          </text>
        ))}

      {/* 关系边（绘制在节点下层，穿过节点时被卡片遮挡） */}
      <g>
        {edges.map((e, i) => {
          const a = layout.pos.get(e.from);
          const b = layout.pos.get(e.to);
          if (!a || !b) return null;
          const meta = EDGE_KIND_META[e.kind];
          const forward = b.x > a.x;
          const same = b.x === a.x;

          let x1: number, y1: number, x2: number, y2: number;
          let c1x: number, c1y: number, c2x: number, c2y: number;

          if (forward) {
            x1 = a.x + NODE_W;
            y1 = a.y + NODE_H / 2;
            x2 = b.x - 2;
            y2 = b.y + NODE_H / 2;
            const d = Math.max(28, (x2 - x1) * 0.45);
            c1x = x1 + d;
            c1y = y1;
            c2x = x2 - d;
            c2y = y2;
          } else if (same) {
            // 同列关系：从右侧绕一小段弧
            x1 = a.x + NODE_W;
            y1 = a.y + NODE_H / 2;
            x2 = b.x + NODE_W + 2;
            y2 = b.y + NODE_H / 2;
            c1x = x1 + 44;
            c1y = y1 + (y2 - y1) * 0.1;
            c2x = x2 + 44;
            c2y = y2 - (y2 - y1) * 0.1;
          } else {
            // 反向（需求拉动 / 金融支持 / 下游回头供给）：从左侧绕回
            x1 = a.x - 2;
            y1 = a.y + NODE_H / 2;
            x2 = b.x + NODE_W + 2;
            y2 = b.y + NODE_H / 2;
            const d = Math.max(46, (x1 - x2) * 0.28);
            c1x = x1 - d;
            c1y = y1;
            c2x = x2 + d;
            c2y = y2;
          }

          const path = `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`;
          const isActive = related ? related.edgeIds.has(i) : false;

          let stroke = "#c3c8d1";
          let strokeWidth = e.kind === "energy" ? 1.8 : 1.3;
          let opacity = e.kind === "energy" ? 0.8 : 0.55;
          let dash = "";
          let marker = "url(#arrow-muted)";

          if (related) {
            if (isActive) {
              stroke = meta.color;
              strokeWidth = meta.width + 0.4;
              opacity = 0.95;
              dash = meta.dash;
              marker = `url(#arrow-${e.kind})`;
            } else {
              stroke = "#d5d9e0";
              strokeWidth = 1;
              opacity = 0.12;
              marker = "";
            }
          }

          return (
            <path
              key={i}
              d={path}
              fill="none"
              stroke={stroke}
              strokeWidth={strokeWidth}
              strokeDasharray={dash || undefined}
              strokeLinecap="round"
              opacity={related && !isActive ? 0.12 : opacity}
              markerEnd={marker || undefined}
            />
          );
        })}
      </g>

      {/* 节点 */}
      <g>
        {nodes.map((n) => {
          const p = layout.pos.get(n.id);
          if (!p) return null;
          const isSelected = selectedId === n.id;
          const isNeighbor = related ? related.nodeIds.has(n.id) && n.id !== activeId : false;
          const dim = related ? !related.nodeIds.has(n.id) : false;
          const highlight = isSelected || (hoverId === n.id);

          return (
            <g
              key={n.id}
              transform={`translate(${p.x}, ${p.y})`}
              onClick={() => onSelect(n.id)}
              onMouseEnter={() => setHoverId(n.id)}
              onMouseLeave={() => setHoverId((h) => (h === n.id ? null : h))}
              onKeyDown={(ev) => {
                if (ev.key === "Enter" || ev.key === " ") {
                  ev.preventDefault();
                  onSelect(n.id);
                }
              }}
              tabIndex={0}
              role="button"
              aria-label={`${n.label}${n.sub ? " " + n.sub : ""}：查看产业链关系`}
              aria-pressed={isSelected}
              style={{ cursor: "pointer", outline: "none" }}
              opacity={dim ? 0.35 : 1}
            >
              <title>
                {n.label}
                {n.sub ? ` · ${n.sub}` : ""}
                {n.count !== undefined ? `（${n.count} 只标的）` : ""}
              </title>
              <rect
                width={NODE_W}
                height={NODE_H}
                rx="10"
                fill={isSelected ? tint(n.accent) : "#ffffff"}
                stroke={highlight || isNeighbor ? n.accent : "#d7dbe2"}
                strokeWidth={highlight ? 1.8 : 1}
              />
              <circle cx="14" cy={n.sub ? 17 : NODE_H / 2} r="3.5" fill={n.accent} />
              {n.sub ? (
                <>
                  <text x="24" y="19" fontSize="13" fontWeight="600" fill="var(--ink-1)">
                    {truncate(n.label, 7)}
                  </text>
                  <text x="24" y="34" fontSize="10" fill="var(--ink-3)">
                    {truncate(n.sub, 13)}
                  </text>
                  {n.count !== undefined && (
                    <text x={NODE_W - 9} y="19" textAnchor="end" fontSize="10" fill="var(--ink-3)">
                      {n.count}
                    </text>
                  )}
                </>
              ) : (
                <>
                  <text x="24" y={NODE_H / 2 + 4.5} fontSize="13.5" fontWeight="600" fill="var(--ink-1)">
                    {n.label}
                  </text>
                  {n.count !== undefined && (
                    <text x={NODE_W - 10} y={NODE_H / 2 + 4} textAnchor="end" fontSize="11" fill="var(--ink-3)">
                      {n.count}
                    </text>
                  )}
                </>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

function tint(hex: string): string {
  // 节点选中态使用浅色底（固定混合白色，保持文字对比度）
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * 0.9);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}
