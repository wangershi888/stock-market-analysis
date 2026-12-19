"use client";

import { useMemo } from "react";
import {
  STATS,
  STOCKS,
  STOCK_BY_CODE,
  L1_NAMES,
  L2_NAMES,
  L1_L2S,
  L2_STOCKS,
  L1_STOCKS,
  L1_LEADER_STOCKS,
  isLeader,
  L2_MARKET_COUNTS,
  type Stock,
} from "@/lib/stocks";
import {
  L1_INFO,
  L1_EDGES,
  OVERVIEW_COLUMNS,
  LAYER_COLORS,
  EDGE_KIND_META,
  type RelationEdge,
} from "@/data/relations";
import { MarketBadge, AhTag, LayerDot, LeaderBadge } from "./Badges";

export type MarketFilter = "all" | "A" | "H" | "AH";

export function passesMarket(s: Stock, f: MarketFilter): boolean {
  if (f === "all") return true;
  if (f === "AH") return Boolean(s.ah);
  return s.market === f;
}

const MARKET_OPTIONS: { key: MarketFilter; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "A", label: "A股" },
  { key: "H", label: "港股" },
  { key: "AH", label: "AH 两地" },
];

// ---------- 图标 ----------

function ArrowRight() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2.5 7h9M8.5 4l3 3-3 3" />
    </svg>
  );
}

function ArrowLeft() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11.5 7h-9M5.5 4l-3 3 3 3" />
    </svg>
  );
}

// ---------- 首页：行业总览 ----------

export function IndustryHome({
  onSelectL1,
  onOpenAll,
}: {
  onSelectL1: (l1Idx: number) => void;
  onOpenAll: () => void;
}) {
  const exchangeCounts = useMemo(() => {
    const c = { SH: 0, SZ: 0, BJ: 0, HK: 0 };
    for (const s of STOCKS) c[s.exchange] += 1;
    return c;
  }, []);

  const l1Index = useMemo(() => new Map(L1_NAMES.map((n, i) => [n, i])), []);

  return (
    <div className="space-y-7">
      {/* 统计瓷砖 */}
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="数据概览">
        <StatTile
          label="A 股标的"
          value={STATS.aCount}
          sub={`沪 ${exchangeCounts.SH} · 深 ${exchangeCounts.SZ} · 北 ${exchangeCounts.BJ}`}
          swatch="#257de0"
        />
        <StatTile
          label="港股标的"
          value={STATS.hCount}
          sub="主板 + GEM，已剔除人民币柜台"
          swatch="#f47230"
        />
        <StatTile
          label="A+H 两地上市"
          value={STATS.ahPairs}
          sub="同一公司行业口径与 A 股统一"
          swatch="linear"
        />
        <StatTile
          label="申万行业"
          value={`${STATS.l1Count} / ${STATS.l2Count}`}
          sub="一级行业 / 二级行业"
          swatch="#6a4ce2"
        />
      </section>

      {/* 标题与全部标的入口 */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-ink">申万一级行业全景</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-ink-2">
            按产业链“资源与能源 → 材料转化 → 装备与科技 → 制造与配套 → 消费与服务 → 金融支持”分层排列。
            点击任一行业查看旗下全部 A+H 标的；或直接翻阅全部 {STATS.total} 只标的。
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAll}
          className="inline-flex items-center gap-2 rounded-lg bg-ink px-3.5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-85"
        >
          全部标的表（{STATS.total}） <ArrowRight />
        </button>
      </section>

      {/* 按产业链层级排列的 31 个一级行业 */}
      <div className="space-y-6">
        {OVERVIEW_COLUMNS.map((col, ci) => (
          <section key={col.name} aria-label={col.name}>
            <header className="mb-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <LayerDot color={LAYER_COLORS[ci]} size={10} />
              <h3 className="text-sm font-semibold text-ink">{col.name}</h3>
              <span className="text-xs text-ink-3">{col.desc}</span>
            </header>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
              {col.industries.map((name) => {
                const idx = l1Index.get(name);
                if (idx === undefined) return null;
                return (
                  <IndustryCard
                    key={name}
                    idx={idx}
                    color={LAYER_COLORS[ci]}
                    onClick={() => onSelectL1(idx)}
                  />
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  sub,
  swatch,
}: {
  label: string;
  value: number | string;
  sub: string;
  swatch: string;
}) {
  return (
    <div className="rounded-xl border border-hairline bg-surface px-4 py-3.5">
      <div className="flex items-center gap-1.5 text-xs text-ink-2">
        {swatch === "linear" ? (
          <span className="inline-flex overflow-hidden rounded-full" aria-hidden>
            <span className="h-2 w-2 bg-[#257de0]" />
            <span className="h-2 w-2 bg-[#f47230]" />
          </span>
        ) : (
          <LayerDot color={swatch} size={8} />
        )}
        {label}
      </div>
      <div className="mt-1.5 text-[26px] font-semibold leading-8 tabular-nums text-ink">{value}</div>
      <div className="mt-1 text-[11px] leading-4 text-ink-3">{sub}</div>
    </div>
  );
}

function IndustryCard({ idx, color, onClick }: { idx: number; color: string; onClick: () => void }) {
  const name = L1_NAMES[idx];
  const { a, h } = { a: L1_STOCKS[idx].filter((i) => STOCKS[i].market === "A").length, h: L1_STOCKS[idx].filter((i) => STOCKS[i].market === "H").length };
  const total = a + h;
  const info = L1_INFO[name];
  const leaders = L1_LEADER_STOCKS[idx].map((i) => STOCKS[i].name);
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${name}：${a} 只 A 股 + ${h} 只港股${leaders.length ? `\n核心龙头：${leaders.join("、")}` : ""}`}
      className="group flex w-full flex-col rounded-xl border border-hairline bg-surface p-4 text-left transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-[0_4px_16px_rgba(11,11,11,0.06)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <LayerDot color={color} size={8} />
          {name}
        </span>
        <span className="text-[11px] text-ink-3">{info?.tag}</span>
      </div>
      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className="text-[24px] font-semibold leading-7 tabular-nums text-ink">{total}</span>
        <span className="text-xs text-ink-2">只标的</span>
        <span className="ml-auto text-[11px] text-ink-3">{L1_L2S[idx].length} 个二级行业</span>
      </div>
      {leaders.length > 0 && (
        <div className="mt-2 flex min-w-0 items-center gap-1.5 text-[11px] leading-4">
          <span className="shrink-0 font-semibold text-[#8a5a00]">★ 龙头</span>
          <span className="truncate text-ink-2">
            {leaders.slice(0, 3).join(" · ")}
            {leaders.length > 3 ? ` 等 ${leaders.length} 家` : ""}
          </span>
        </div>
      )}
      {/* A/H 构成迷你条：2px 间隔，身份另有文字与色块图例 */}
      <div className="mt-3 flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {a > 0 && <span className="rounded-full bg-[#257de0]" style={{ flexGrow: a, flexBasis: 0 }} />}
        {h > 0 && <span className="rounded-full bg-[#f47230]" style={{ flexGrow: h, flexBasis: 0 }} />}
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-ink-2">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-[#257de0]" aria-hidden />
          A股 {a}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-[#f47230]" aria-hidden />
          港股 {h}
        </span>
      </div>
    </button>
  );
}

// ---------- 行业详情 ----------

export function IndustryDetail({
  l1Idx,
  l2Idx,
  market,
  onMarketChange,
  onBack,
  onSelectL1,
  onSelectL2,
  onOpenStock,
  onOpenGraph,
  onOpenAll,
}: {
  l1Idx: number;
  l2Idx: number | null;
  market: MarketFilter;
  onMarketChange: (m: MarketFilter) => void;
  onBack: () => void;
  onSelectL1: (l1Idx: number) => void;
  onSelectL2: (l2Idx: number | null) => void;
  onOpenStock: (stockIdx: number) => void;
  onOpenGraph: (l1Name: string) => void;
  onOpenAll: () => void;
}) {
  const l1Name = L1_NAMES[l1Idx];
  const info = L1_INFO[l1Name];
  const layerIdx = OVERVIEW_COLUMNS.findIndex((c) => c.industries.includes(l1Name));
  const layer = layerIdx >= 0 ? OVERVIEW_COLUMNS[layerIdx] : null;
  const layerColor = layerIdx >= 0 ? LAYER_COLORS[layerIdx] : LAYER_COLORS[0];

  const incoming = useMemo(() => L1_EDGES.filter((e) => e.to === l1Name), [l1Name]);
  const outgoing = useMemo(() => L1_EDGES.filter((e) => e.from === l1Name), [l1Name]);

  const allIdx = L1_STOCKS[l1Idx];
  const counts = useMemo(() => {
    let a = 0, h = 0, ah = 0;
    for (const i of allIdx) {
      const s = STOCKS[i];
      if (s.market === "A") a += 1; else h += 1;
      if (s.ah) ah += 1;
    }
    return { all: allIdx.length, A: a, H: h, AH: ah };
  }, [allIdx]);

  const l2List = l2Idx !== null ? [l2Idx] : L1_L2S[l1Idx];
  const sections = l2List
    .map((l2) => ({
      l2,
      stocks: L2_STOCKS[l2].filter((i) => passesMarket(STOCKS[i], market)),
    }))
    .filter((x) => x.stocks.length > 0);
  const shownCount = sections.reduce((acc, x) => acc + x.stocks.length, 0);

  const l1IndexOf = (name: string) => L1_NAMES.indexOf(name);

  // 核心龙头（按当前市场 / 二级筛选适配：港股筛选下，A 股龙头的 H 股对照同样视为龙头）
  const leaders: number[] = [];
  for (const si of L1_LEADER_STOCKS[l1Idx]) {
    const s = STOCKS[si];
    if (l2Idx !== null && s.l2Idx !== l2Idx) continue;
    if (passesMarket(s, market)) {
      leaders.push(si);
    } else if (s.ah) {
      const pairIdx = STOCK_BY_CODE.get(s.ah);
      if (pairIdx !== undefined && STOCKS[pairIdx].l2Idx === s.l2Idx && passesMarket(STOCKS[pairIdx], market)) {
        leaders.push(pairIdx);
      }
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-ink-2 transition-colors hover:bg-soft hover:text-ink"
        >
          <ArrowLeft /> 返回行业总览
        </button>
        <button type="button" onClick={onOpenAll} className="text-sm text-ink-2 underline-offset-4 hover:text-brand hover:underline">
          全部标的表 →
        </button>
      </div>

      {/* 行业头部 */}
      <header className="rounded-xl border border-hairline bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0 flex-1 basis-[320px]">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-2">
              <span className="inline-flex items-center gap-1.5">
                <LayerDot color={layerColor} />
                {layer ? `${layer.name} · ` : ""}
              </span>
              <span className="rounded bg-soft px-1.5 py-0.5 text-[11px] font-medium text-ink-2">{info.tag}</span>
            </div>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">{l1Name}</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-2">{info.thesis}</p>
          </div>
          <div className="flex shrink-0 items-center gap-5">
            <div>
              <div className="text-xs text-ink-3">当前展示</div>
              <div className="mt-0.5 text-2xl font-semibold tabular-nums text-ink">{shownCount}</div>
            </div>
            <div className="text-xs leading-5 text-ink-2">
              <div>A股 {counts.A} 只</div>
              <div>港股 {counts.H} 只</div>
              <div>其中 AH 两地 {counts.AH} 只</div>
            </div>
            <button
              type="button"
              onClick={() => onOpenGraph(l1Name)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-2 text-xs font-medium text-ink-2 transition-colors hover:border-brand hover:text-brand"
            >
              产业链图谱 <ArrowRight />
            </button>
          </div>
        </div>

        {/* 核心龙头速览 */}
        {leaders.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 rounded-lg border border-[#f0e0b5] bg-[#fffaf0] px-3 py-2.5">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-[#8a5a00]">
              <svg width="11" height="11" viewBox="0 0 10 10" aria-hidden>
                <path d="M5 0.5l1.4 2.8 3.1.45-2.25 2.2.53 3.1L5 7.6 2.22 9.05l.53-3.1L.5 3.75l3.1-.45z" fill="currentColor" />
              </svg>
              核心龙头
              <span className="font-normal text-[#a17b3a]">({leaders.length})</span>
            </span>
            {leaders.map((si) => {
              const s = STOCKS[si];
              return (
                <button
                  key={s.code + s.market}
                  type="button"
                  onClick={() => onOpenStock(si)}
                  title={`${s.name}（${s.code}）· ${L2_NAMES[s.l2Idx]}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#ecdcb5] bg-surface px-2 py-1 text-[13px] leading-5 transition-colors hover:border-[#c9973a] hover:bg-[#fffdf7]"
                >
                  <span className="font-semibold text-ink">{s.name}</span>
                  <span className="font-mono text-[11px] tabular-nums text-ink-3">{s.code}</span>
                  <MarketBadge market={s.market} />
                  {s.ah && <AhTag />}
                </button>
              );
            })}
          </div>
        )}

        {/* 上下游关系速览 */}
        {(incoming.length > 0 || outgoing.length > 0) && (
          <div className="mt-4 space-y-2.5 border-t border-hairline pt-4">
            {incoming.length > 0 && (
              <RelationStrip
                title="上游供给它"
                edges={incoming}
                pick={incoming.map((e) => ({ name: e.from, label: e.label }))}
                onPick={(name) => onSelectL1(l1IndexOf(name))}
              />
            )}
            {outgoing.length > 0 && (
              <RelationStrip
                title="它供给下游"
                edges={outgoing}
                pick={outgoing.map((e) => ({ name: e.to, label: e.label }))}
                onPick={(name) => onSelectL1(l1IndexOf(name))}
              />
            )}
          </div>
        )}
      </header>

      {/* 市场筛选 + 二级过滤提示 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#e9ecf1] p-1" role="tablist" aria-label="市场筛选">
          {MARKET_OPTIONS.map((opt) => {
            const active = market === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onMarketChange(opt.key)}
                className={`rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                  active ? "bg-surface font-semibold text-ink shadow-sm" : "text-ink-2 hover:text-ink"
                }`}
              >
                {opt.label}
                <span className="ml-1 tabular-nums text-ink-3">{counts[opt.key]}</span>
              </button>
            );
          })}
        </div>
        {l2Idx !== null && (
          <button
            type="button"
            onClick={() => onSelectL2(null)}
            className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 py-1.5 text-xs text-ink-2 transition-colors hover:border-brand hover:text-brand"
          >
            仅看二级行业：<span className="font-medium text-ink">{L2_NAMES[l2Idx]}</span>
            <span aria-hidden>×</span>
          </button>
        )}
      </div>

      {/* 二级行业分组 + 标的小片 */}
      {sections.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface px-6 py-14 text-center text-sm text-ink-3">
          当前筛选条件下没有标的，试试切换市场筛选。
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map(({ l2, stocks }) => (
            <section key={l2} className="rounded-xl border border-hairline bg-surface">
              <header className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-2.5">
                <h3 className="text-sm font-semibold text-ink">{L2_NAMES[l2]}</h3>
                <span className="text-xs tabular-nums text-ink-3">
                  {stocks.length} 只
                  <span className="ml-2 hidden sm:inline">
                    A {L2_MARKET_COUNTS[l2].a} · H {L2_MARKET_COUNTS[l2].h}
                  </span>
                </span>
              </header>
              <div className="flex flex-wrap gap-1.5 p-4">
                {stocks.map((si) => {
                  const s = STOCKS[si];
                  const leader = isLeader(si);
                  return (
                    <button
                      key={s.code + s.market}
                      type="button"
                      onClick={() => onOpenStock(si)}
                      title={`${leader ? "★ 行业龙头 · " : ""}${s.name}（${s.code}）· ${L1_NAMES[s.l1Idx]} / ${L2_NAMES[s.l2Idx]}`}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[13px] leading-5 transition-colors hover:border-brand hover:bg-[#f3f8fe] ${
                        leader ? "border-[#e8cf95] bg-[#fffbf2]" : "border-hairline bg-surface"
                      }`}
                    >
                      <span className={`text-ink ${leader ? "font-semibold" : "font-medium"}`}>{s.name}</span>
                      <span className="font-mono text-[11px] tabular-nums text-ink-3">{s.code}</span>
                      {leader && <LeaderBadge />}
                      <MarketBadge market={s.market} />
                      {s.ah && <AhTag />}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function RelationStrip({
  title,
  edges,
  pick,
  onPick,
}: {
  title: string;
  edges: RelationEdge[];
  pick: { name: string; label: string }[];
  onPick: (name: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
      <span className="mr-1 inline-flex items-center gap-1 font-medium text-ink-2">
        {title}
        <span className="text-ink-3">({edges.length})</span>
      </span>
      {pick.map((p, i) => (
        <button
          key={`${p.name}-${i}`}
          type="button"
          onClick={() => onPick(p.name)}
          title={`${edges[i].label}：${edges[i].detail}`}
          className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-hairline px-2.5 py-1 transition-colors hover:border-brand hover:bg-[#f3f8fe]"
        >
          <span
            aria-hidden
            className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: EDGE_KIND_META[edges[i].kind].color }}
          />
          <span className="font-medium text-ink">{p.name}</span>
          <span className="truncate text-ink-3" style={{ maxWidth: 150 }}>
            {p.label}
          </span>
        </button>
      ))}
    </div>
  );
}
