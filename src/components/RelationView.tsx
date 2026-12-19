"use client";

import { useMemo, useState } from "react";
import { L1_NAMES, L2_NAMES, L1_STOCKS, L2_STOCKS, STOCKS } from "@/lib/stocks";
import {
  OVERVIEW_COLUMNS,
  LAYER_COLORS,
  L1_INFO,
  L1_EDGES,
  CHAINS,
  EDGE_KIND_META,
  type EdgeKind,
  type Chain,
  type ChainNode,
} from "@/data/relations";
import IndustryGraph, { type GraphNode, type GraphEdge } from "./IndustryGraph";
import { LayerDot } from "./Badges";

export interface RelationBoot {
  chainId: string;
  l1?: string;
  l2?: string;
  nonce: number;
}

interface Props {
  boot: RelationBoot | null;
  onOpenIndustry: (l1Idx: number, l2Idx: number | null) => void;
}

function computeInitialSelected(boot: RelationBoot | null, tab: string): string | null {
  if (!boot) return null;
  if (tab === "overview") {
    return boot.l1 && L1_NAMES.includes(boot.l1) ? boot.l1 : null;
  }
  const chain = CHAINS.find((c) => c.id === tab);
  if (!chain) return null;
  const found =
    chain.nodes.find((n) => (boot.l2 && n.l2 === boot.l2) || (boot.l1 && n.l1 === boot.l1 && !n.l2)) ||
    chain.nodes.find((n) => boot.l1 && n.l1 === boot.l1);
  return found?.id ?? null;
}

function chainNodeCount(n: ChainNode): number | undefined {
  if (n.l2) {
    const idx = L2_NAMES.indexOf(n.l2);
    return idx >= 0 ? L2_STOCKS[idx].length : undefined;
  }
  if (n.l1) {
    const idx = L1_NAMES.indexOf(n.l1);
    return idx >= 0 ? L1_STOCKS[idx].length : undefined;
  }
  return undefined;
}

export default function RelationView({ boot, onOpenIndustry }: Props) {
  const initialTab =
    boot?.chainId === "overview" || CHAINS.some((c) => c.id === boot?.chainId)
      ? (boot?.chainId as string)
      : "overview";
  const [tab, setTab] = useState(initialTab);
  const [selected, setSelected] = useState<string | null>(() => computeInitialSelected(boot, initialTab));

  const switchTab = (id: string) => {
    setTab(id);
    setSelected(null);
  };

  const overviewNodes: GraphNode[] = useMemo(
    () =>
      OVERVIEW_COLUMNS.flatMap((col, ci) =>
        col.industries.map((name) => ({
          id: name,
          label: name,
          col: ci,
          accent: LAYER_COLORS[ci],
          count: L1_STOCKS[L1_NAMES.indexOf(name)].length,
        })),
      ),
    [],
  );
  const overviewEdges: GraphEdge[] = useMemo(
    () => L1_EDGES.map((e) => ({ from: e.from, to: e.to, kind: e.kind })),
    [],
  );

  const chain = tab === "overview" ? null : (CHAINS.find((c) => c.id === tab) ?? null);
  const chainGraph = useMemo(() => {
    if (!chain) return null;
    const nodes: GraphNode[] = chain.nodes.map((n) => ({
      id: n.id,
      label: n.label,
      sub: n.sub,
      col: n.col,
      accent: LAYER_COLORS[n.col % LAYER_COLORS.length],
      count: chainNodeCount(n),
    }));
    const edges: GraphEdge[] = chain.edges.map((e) => ({
      from: e.from,
      to: e.to,
      kind: e.kind ?? "supply",
    }));
    return { nodes, edges };
  }, [chain]);

  const nodes = chainGraph ? chainGraph.nodes : overviewNodes;
  const edges = chainGraph ? chainGraph.edges : overviewEdges;

  return (
    <div className="space-y-5">
      {/* 视图切换 */}
      <div className="thin-scroll flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => switchTab("overview")}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
            tab === "overview"
              ? "border-ink bg-ink font-medium text-white"
              : "border-hairline bg-surface text-ink-2 hover:border-hairline-2 hover:text-ink"
          }`}
        >
          全景图谱 · 31 个一级行业
        </button>
        {CHAINS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => switchTab(c.id)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
              tab === c.id
                ? "border-ink bg-ink font-medium text-white"
                : "border-hairline bg-surface text-ink-2 hover:border-hairline-2 hover:text-ink"
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_370px]">
        {/* 图谱卡片 */}
        <section className="min-w-0 rounded-xl border border-hairline bg-surface">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-5 py-3.5">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-ink">
                {chain ? chain.name : "申万一级行业关系全景"}
              </h3>
              <p className="mt-0.5 text-xs leading-5 text-ink-2">
                {chain ? chain.tagline : "箭头方向：上游供给 → 下游需求；点击节点高亮关联并查看逻辑解读"}
              </p>
            </div>
            <span className="shrink-0 text-[11px] tabular-nums text-ink-3">
              {nodes.length} 个节点 · {edges.length} 条关系
            </span>
          </header>
          <div className="thin-scroll overflow-x-auto p-3 sm:p-4">
            <IndustryGraph
              key={tab}
              nodes={nodes}
              edges={edges}
              selectedId={selected}
              onSelect={(id) => setSelected((cur) => (cur === id ? null : id))}
              columnHeaders={chain ? chain.columns : OVERVIEW_COLUMNS.map((c) => c.name)}
              ariaLabel={chain ? `${chain.name}关系图` : "申万一级行业关系全景图"}
            />
          </div>
          <footer className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-hairline px-5 py-3 text-xs text-ink-2">
            {(["supply", "energy", "demand", "support"] as EdgeKind[]).map((kind) => (
              <span key={kind} className="inline-flex items-center gap-1.5">
                <svg width="24" height="8" aria-hidden>
                  <line
                    x1="1"
                    y1="4"
                    x2="23"
                    y2="4"
                    stroke={EDGE_KIND_META[kind].color}
                    strokeWidth={kind === "energy" ? 2.4 : 1.8}
                    strokeDasharray={EDGE_KIND_META[kind].dash || undefined}
                    strokeLinecap="round"
                  />
                </svg>
                {EDGE_KIND_META[kind].label}
              </span>
            ))}
            <span className="ml-auto hidden text-ink-3 sm:inline">悬停预览关联 · 点击固定选择</span>
          </footer>
        </section>

        {/* 侧边解读面板 */}
        <aside className="thin-scroll space-y-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:pr-0.5">
          {chain ? (
            <ChainPanel chain={chain} selectedId={selected} onSelect={setSelected} onOpenIndustry={onOpenIndustry} />
          ) : (
            <OverviewPanel
              selected={selected}
              onSelect={setSelected}
              onOpenIndustry={onOpenIndustry}
              onSwitchChain={(id) => switchTab(id)}
            />
          )}
        </aside>
      </div>
    </div>
  );
}

// ---------- 全景侧栏 ----------

function OverviewPanel({
  selected,
  onSelect,
  onOpenIndustry,
  onSwitchChain,
}: {
  selected: string | null;
  onSelect: (id: string | null) => void;
  onOpenIndustry: (l1Idx: number, l2Idx: number | null) => void;
  onSwitchChain: (id: string) => void;
}) {
  if (!selected) {
    return (
      <>
        <div className="rounded-xl border border-hairline bg-surface p-5">
          <h3 className="text-sm font-semibold text-ink">如何读这张图</h3>
          <ul className="mt-2.5 space-y-1.5 text-[13px] leading-6 text-ink-2">
            <li>· 从左到右：资源与能源 → 材料转化 → 装备与科技 → 制造与配套 → 消费与服务，最右侧是金融支持。</li>
            <li>· 线条方向表示“谁供给谁 / 谁拉动谁”：板块级关系，落到个股需结合具体业务。</li>
            <li>· 点击任一行业节点，右侧会列出它的上游依赖、下游去向与完整逻辑解释。</li>
          </ul>
        </div>

        <div className="rounded-xl border border-hairline bg-surface p-5">
          <h3 className="text-sm font-semibold text-ink">三条底层主线</h3>
          <div className="mt-3 space-y-2.5">
            <button
              type="button"
              onClick={() => onSelect("公用事业")}
              className="w-full rounded-lg border border-hairline p-3 text-left transition-colors hover:border-brand hover:bg-[#f3f8fe]"
            >
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                <LayerDot color="#f47230" /> 能源是一切产业的基础
              </div>
              <p className="mt-1 text-xs leading-5 text-ink-2">
                煤炭、石油石化提供动力与原料，转化成电力后驱动电解铝、钢铁、化工、算力等一切生产活动。
              </p>
            </button>
            <button
              type="button"
              onClick={() => onSelect("汽车")}
              className="w-full rounded-lg border border-hairline p-3 text-left transition-colors hover:border-brand hover:bg-[#f3f8fe]"
            >
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                <LayerDot color="#f2a600" /> 制造链主向上拉动配套
              </div>
              <p className="mt-1 text-xs leading-5 text-ink-2">
                造车拉动玻璃、轮胎、电池、芯片等零部件，再向上传导到化工、钢铁、有色与建材。
              </p>
            </button>
            <button
              type="button"
              onClick={() => onSelect("银行")}
              className="w-full rounded-lg border border-hairline p-3 text-left transition-colors hover:border-brand hover:bg-[#f3f8fe]"
            >
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                <LayerDot color="#008a17" /> 金融服务实体
              </div>
              <p className="mt-1 text-xs leading-5 text-ink-2">
                银行与非银金融为地产、基建、汽车与新能源提供信贷、保险与直接融资，放大产业周期。
              </p>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-surface p-5">
          <h3 className="text-sm font-semibold text-ink">重点产业链拆解</h3>
          <p className="mt-1 text-xs text-ink-2">细化到申万二级行业，节点可直达对应标的。</p>
          <div className="mt-3 grid gap-2">
            {CHAINS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSwitchChain(c.id)}
                className="flex items-center justify-between gap-2 rounded-lg border border-hairline px-3 py-2.5 text-left transition-colors hover:border-brand hover:bg-[#f3f8fe]"
              >
                <span>
                  <span className="block text-[13px] font-medium text-ink">{c.name}</span>
                  <span className="mt-0.5 block text-[11px] text-ink-3">{c.tagline}</span>
                </span>
                <span className="text-ink-3" aria-hidden>→</span>
              </button>
            ))}
          </div>
        </div>
      </>
    );
  }

  const info = L1_INFO[selected];
  const l1Idx = L1_NAMES.indexOf(selected);
  const layerIdx = OVERVIEW_COLUMNS.findIndex((c) => c.industries.includes(selected));
  const layer = layerIdx >= 0 ? OVERVIEW_COLUMNS[layerIdx] : null;
  const layerColor = layerIdx >= 0 ? LAYER_COLORS[layerIdx] : LAYER_COLORS[0];
  const incoming = L1_EDGES.filter((e) => e.to === selected);
  const outgoing = L1_EDGES.filter((e) => e.from === selected);
  const stocks = l1Idx >= 0 ? L1_STOCKS[l1Idx] : [];
  const aCnt = stocks.filter((i) => STOCKS[i].market === "A").length;
  const hCnt = stocks.length - aCnt;

  return (
    <div className="rounded-xl border border-hairline bg-surface p-5">
      <div className="flex items-center gap-2 text-xs text-ink-2">
        <LayerDot color={layerColor} />
        {layer?.name}
        {info && <span className="rounded bg-soft px-1.5 py-0.5 text-[11px] font-medium text-ink-2">{info.tag}</span>}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-3">
        <h3 className="text-xl font-semibold tracking-tight text-ink">{selected}</h3>
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="rounded-md px-1.5 py-1 text-xs text-ink-3 hover:bg-soft hover:text-ink"
        >
          取消选择
        </button>
      </div>
      {info && <p className="mt-2 text-[13px] leading-6 text-ink-2">{info.thesis}</p>}
      <div className="mt-3 flex items-center gap-3 text-xs text-ink-2">
        <span className="font-medium text-ink">{stocks.length} 只标的</span>
        <span>A股 {aCnt}</span>
        <span>港股 {hCnt}</span>
      </div>
      {l1Idx >= 0 && (
        <button
          type="button"
          onClick={() => onOpenIndustry(l1Idx, null)}
          className="mt-3 w-full rounded-lg bg-ink px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-85"
        >
          查看「{selected}」全部 {stocks.length} 只标的 →
        </button>
      )}

      <RelationList title={`上游 · 谁供给它（${incoming.length}）`} edges={incoming} side="from" onSelect={onSelect} />
      <RelationList title={`下游 · 它供给谁（${outgoing.length}）`} edges={outgoing} side="to" onSelect={onSelect} />

      {incoming.length === 0 && outgoing.length === 0 && (
        <p className="mt-4 rounded-lg bg-soft p-3 text-xs leading-5 text-ink-2">
          该行业业务多元、缺少统一的上下游关系，在产业链图谱中相对独立。
        </p>
      )}
    </div>
  );
}

function RelationList({
  title,
  edges,
  side,
  onSelect,
}: {
  title: string;
  edges: { from: string; to: string; kind: EdgeKind; label: string; detail: string }[];
  side: "from" | "to";
  onSelect: (id: string) => void;
}) {
  if (edges.length === 0) return null;
  return (
    <section className="mt-5">
      <h4 className="text-xs font-semibold tracking-wide text-ink-2">{title}</h4>
      <div className="mt-2 space-y-2">
        {edges.map((e, i) => {
          const other = side === "from" ? e.from : e.to;
          const meta = EDGE_KIND_META[e.kind];
          return (
            <button
              key={`${other}-${i}`}
              type="button"
              onClick={() => onSelect(other)}
              className="block w-full rounded-lg border border-hairline p-2.5 text-left transition-colors hover:border-brand hover:bg-[#f3f8fe]"
            >
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px]">
                <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: meta.color }} aria-hidden />
                <span className="font-medium text-ink">
                  {side === "from" ? `${other} → ${e.to}` : `${e.from} → ${other}`}
                </span>
                <span className="text-xs text-ink-2">· {e.label}</span>
                {e.kind !== "supply" && (
                  <span className="rounded bg-soft px-1 py-0.5 text-[10px] text-ink-2">{meta.label}</span>
                )}
              </div>
              <p className="mt-1 text-xs leading-5 text-ink-2">{e.detail}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ---------- 产业链侧栏 ----------

function ChainPanel({
  chain,
  selectedId,
  onSelect,
  onOpenIndustry,
}: {
  chain: Chain;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpenIndustry: (l1Idx: number, l2Idx: number | null) => void;
}) {
  const node = selectedId ? chain.nodes.find((n) => n.id === selectedId) ?? null : null;
  const labelOf = (id: string) => chain.nodes.find((n) => n.id === id)?.label ?? id;
  const relatedEdges = node ? chain.edges.filter((e) => e.from === node.id || e.to === node.id) : [];

  let count: number | undefined;
  let l1Idx = -1, l2Idx: number | null = null;
  if (node) {
    if (node.l1) l1Idx = L1_NAMES.indexOf(node.l1);
    if (node.l2) {
      const i = L2_NAMES.indexOf(node.l2);
      l2Idx = i >= 0 ? i : null;
    }
    if (node.l2 && l2Idx !== null) count = L2_STOCKS[l2Idx].length;
    else if (node.l1 && l1Idx >= 0) count = L1_STOCKS[l1Idx].length;
  }

  return (
    <>
      {node ? (
        <div className="rounded-xl border border-hairline bg-surface p-5">
          <div className="flex items-center gap-2 text-xs text-ink-2">
            <LayerDot color={LAYER_COLORS[node.col % LAYER_COLORS.length]} />
            {chain.columns[node.col]}
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="ml-auto rounded-md px-1.5 py-0.5 text-xs text-ink-3 hover:bg-soft hover:text-ink"
            >
              取消选择
            </button>
          </div>
          <h3 className="mt-1.5 text-xl font-semibold tracking-tight text-ink">{node.label}</h3>
          {node.sub && <div className="mt-0.5 text-xs text-ink-2">{node.sub}</div>}
          <p className="mt-2.5 text-[13px] leading-6 text-ink-2">{node.desc}</p>
          {node.l1 && (
            <div className="mt-3 space-y-2">
              <div className="text-xs text-ink-2">
                对应申万{node.l2 ? `二级「${node.l2}」（一级：${node.l1}）` : `一级「${node.l1}」`}
                {count !== undefined && (
                  <span className="ml-1.5 font-medium text-ink">{count} 只标的</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenIndustry(l1Idx, l2Idx)}
                className="w-full rounded-lg bg-ink px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-85"
              >
                查看「{node.l2 ?? node.l1}」{count !== undefined ? `全部 ${count} 只` : ""}标的 →
              </button>
            </div>
          )}
          {relatedEdges.length > 0 && (
            <div className="mt-4">
              <h4 className="text-xs font-semibold tracking-wide text-ink-2">环节关系</h4>
              <ul className="mt-2 space-y-1.5 text-xs leading-5 text-ink-2">
                {relatedEdges.map((e, i) => (
                  <li key={i} className="flex gap-1.5">
                    <span aria-hidden className="mt-[7px] inline-block h-1 w-1 shrink-0 rounded-full bg-ink-3" />
                    <span>
                      <span className="font-medium text-ink">
                        {labelOf(e.from)} → {labelOf(e.to)}
                      </span>
                      {e.label ? `：${e.label}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-ink bg-ink p-5 text-white">
          <div className="text-xs text-white/60">{chain.name}</div>
          <h3 className="mt-1 text-lg font-semibold">{chain.tagline}</h3>
          <p className="mt-2 text-xs leading-5 text-white/70">
            点击左侧任一节点，查看它在链条中的角色、关联关系与对应申万行业标的。
          </p>
        </div>
      )}

      <div className="rounded-xl border border-hairline bg-surface p-5">
        <h4 className="text-sm font-semibold text-ink">链条核心逻辑</h4>
        <div className="mt-3 space-y-3.5">
          {chain.insights.map((ins, i) => (
            <div key={i}>
              <div className="text-[13px] font-semibold text-ink">{ins.title}</div>
              <p className="mt-1 text-xs leading-5 text-ink-2">{ins.text}</p>
            </div>
          ))}
        </div>

        {!node && (
          <div className="mt-4 border-t border-hairline pt-3.5">
            <h4 className="text-xs font-semibold tracking-wide text-ink-2">主要传导关系</h4>
            <ul className="mt-2 space-y-1.5 text-xs leading-5 text-ink-2">
              {chain.edges
                .filter((e) => e.label)
                .map((e, i) => (
                  <li key={i} className="flex gap-1.5">
                    <span aria-hidden className="mt-[7px] inline-block h-1 w-1 shrink-0 rounded-full bg-ink-3" />
                    <span>
                      <span className="font-medium text-ink">
                        {labelOf(e.from)} → {labelOf(e.to)}
                      </span>
                      ：{e.label}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}
