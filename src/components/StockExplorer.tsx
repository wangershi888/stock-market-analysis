"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  STATS,
  STOCKS,
  L2_L1,
  ALL_STOCKS_ORDERED,
  DATA_SOURCE,
  searchStocks,
} from "@/lib/stocks";
import { IndustryHome, IndustryDetail, passesMarket, type MarketFilter } from "./IndustryOverview";
import StockList from "./StockList";
import StockDrawer from "./StockDrawer";
import AhPairsView from "./AhPairsView";
import RelationView, { type RelationBoot } from "./RelationView";
import { MarketBadge, AhTag } from "./Badges";
import { LAYER_COLORS } from "@/data/relations";

type Tab = "industries" | "relations" | "ah";

const TABS: { id: Tab; label: string }[] = [
  { id: "industries", label: "行业全景" },
  { id: "relations", label: "产业链关系" },
  { id: "ah", label: "AH 两地上市" },
];

const MARKET_OPTIONS: { key: MarketFilter; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "A", label: "A股" },
  { key: "H", label: "港股" },
  { key: "AH", label: "AH 两地" },
];

const SUGGESTIONS = ["贵州茅台", "宁德时代", "腾讯控股", "比亚迪", "中芯国际", "工商银行", "寒武纪", "泡泡玛特"];

function scrollTop() {
  window.scrollTo({ top: 0 });
}

export default function StockExplorer() {
  const [tab, setTab] = useState<Tab>("industries");
  const [query, setQuery] = useState("");
  const [selectedL1, setSelectedL1] = useState<number | null>(null);
  const [selectedL2, setSelectedL2] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [market, setMarket] = useState<MarketFilter>("all");
  const [drawerStock, setDrawerStock] = useState<number | null>(null);
  const [relationBoot, setRelationBoot] = useState<RelationBoot | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const q = query.trim();
  const searching = q.length > 0;
  const search = useMemo(() => (searching ? searchStocks(q) : null), [q, searching]);

  const allCounts = useMemo(() => {
    let a = 0, h = 0, ah = 0;
    for (const s of STOCKS) {
      if (s.market === "A") a += 1; else h += 1;
      if (s.ah) ah += 1;
    }
    return { all: STOCKS.length, A: a, H: h, AH: ah };
  }, []);

  const allFiltered = useMemo(
    () => ALL_STOCKS_ORDERED.filter((i) => passesMarket(STOCKS[i], market)),
    [market],
  );

  // 快捷键：/ 或 Ctrl/Cmd+K 聚焦搜索，Esc 清空/收起
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
      if ((e.key === "/" && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === "Escape" && document.activeElement === searchRef.current) {
        if (query) setQuery("");
        else searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [query]);

  const goTab = useCallback((t: Tab) => {
    setTab(t);
    setQuery("");
    scrollTop();
  }, []);

  const goHome = useCallback(() => {
    setTab("industries");
    setSelectedL1(null);
    setSelectedL2(null);
    setShowAll(false);
    setQuery("");
    scrollTop();
  }, []);

  const goIndustry = useCallback((l1Idx: number, l2Idx: number | null = null) => {
    setTab("industries");
    setShowAll(false);
    setQuery("");
    setSelectedL1(l1Idx);
    setSelectedL2(l2Idx);
    setDrawerStock(null);
    scrollTop();
  }, []);

  const goAll = useCallback(() => {
    setTab("industries");
    setSelectedL1(null);
    setSelectedL2(null);
    setShowAll(true);
    setQuery("");
    setDrawerStock(null);
    scrollTop();
  }, []);

  const goGraph = useCallback((l1Name?: string) => {
    setTab("relations");
    setQuery("");
    setDrawerStock(null);
    setRelationBoot({ chainId: "overview", l1: l1Name, nonce: Date.now() });
    scrollTop();
  }, []);

  const clearSearch = useCallback(() => {
    setQuery("");
    searchRef.current?.blur();
  }, []);

  return (
    <div className="min-h-full">
      {/* 顶部导航 */}
      <header className="sticky top-0 z-30 border-b border-hairline bg-surface/95 backdrop-blur">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
            <button type="button" onClick={goHome} className="flex items-center gap-2.5 text-left" aria-label="返回行业全景首页">
              <span className="grid grid-cols-2 gap-0.5" aria-hidden>
                <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: LAYER_COLORS[0] }} />
                <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: LAYER_COLORS[1] }} />
                <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: LAYER_COLORS[2] }} />
                <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: LAYER_COLORS[4] }} />
              </span>
              <span className="leading-tight">
                <span className="block text-[15px] font-semibold tracking-tight text-ink">A+H 行业全景</span>
                <span className="hidden text-[11px] text-ink-3 md:block">申万行业分类 · 产业链关系图谱</span>
              </span>
            </button>

            {/* 全局搜索 */}
            <div className="relative order-3 w-full sm:order-2 sm:flex-1 sm:max-w-[600px]">
              <svg
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3"
                width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden
              >
                <circle cx="7" cy="7" r="4.6" />
                <path d="M10.5 10.5L14 14" />
              </svg>
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                type="search"
                enterKeyHint="search"
                placeholder="搜索全部 A+H 标的：代码 / 简称 / 拼音，如 300750、茅台、gzmt"
                aria-label="全局搜索标的"
                className="h-10 w-full rounded-lg border border-hairline bg-[#f4f6f9] pl-9 pr-16 text-sm text-ink outline-none transition-colors placeholder:text-ink-3 focus:border-brand focus:bg-surface focus:ring-2 focus:ring-[rgba(37,125,224,0.15)] [&::-webkit-search-cancel-button]:hidden"
              />
              {query ? (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="清除搜索"
                  className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 hover:bg-soft hover:text-ink"
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                    <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
                  </svg>
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-hairline bg-surface px-1.5 py-0.5 text-[11px] text-ink-3 sm:block">
                  /
                </kbd>
              )}
            </div>

            <div className="order-2 ml-auto flex items-center gap-3 text-xs text-ink-2 sm:order-3">
              <span className="hidden text-ink-3 lg:inline">本地数据 · 更新 {STATS.updatedAt}</span>
              <span className="hidden items-center gap-1.5 md:inline-flex">
                <MarketBadge market="A" /> {STATS.aCount}
                <span className="text-ink-3">·</span>
                <MarketBadge market="H" /> {STATS.hCount}
              </span>
            </div>
          </div>

          {/* 标签页 */}
          <nav className="thin-scroll flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="主导航">
            {TABS.map((t) => {
              const active = !searching && tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    goTab(t.id);
                    if (t.id === "industries") {
                      setSelectedL1(null);
                      setSelectedL2(null);
                      setShowAll(false);
                    }
                  }}
                  className={`relative -mb-px inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2.5 text-sm transition-colors sm:px-3 ${
                    active
                      ? "border-ink font-semibold text-ink"
                      : "border-transparent text-ink-2 hover:text-ink"
                  }`}
                >
                  {t.label}
                  {t.id === "industries" && (
                    <span className="hidden text-[11px] font-normal tabular-nums text-ink-3 sm:inline">31 行业</span>
                  )}
                  {t.id === "ah" && (
                    <span className="hidden text-[11px] font-normal tabular-nums text-ink-3 sm:inline">{STATS.ahPairs} 对</span>
                  )}
                </button>
              );
            })}
            <span className="ml-auto hidden items-center gap-2 py-2.5 text-[11px] text-ink-3 md:inline-flex">
              数据口径：申万 2021 一级 / 二级行业 · A 股 {STATS.aCount} · 港股 {STATS.hCount}
            </span>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
        {searching && search ? (
          <SearchResultsView
            query={q}
            search={search}
            onOpenStock={setDrawerStock}
            onClear={clearSearch}
            onSetQuery={(text) => setQuery(text)}
            onGoIndustry={goIndustry}
          />
        ) : tab === "relations" ? (
          <RelationView
            key={relationBoot?.nonce ?? "rel-default"}
            boot={relationBoot}
            onOpenIndustry={goIndustry}
          />
        ) : tab === "ah" ? (
          <AhPairsView onOpenStock={setDrawerStock} />
        ) : showAll ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAll(false);
                    scrollTop();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-ink-2 transition-colors hover:bg-soft hover:text-ink"
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M11.5 7h-9M5.5 4l-3 3 3 3" />
                  </svg>
                  返回行业总览
                </button>
                <h2 className="mt-1 text-xl font-semibold tracking-tight text-ink">
                  全部标的 <span className="ml-1 text-base font-normal tabular-nums text-ink-2">{allFiltered.length} 只</span>
                </h2>
                <p className="mt-1 text-sm text-ink-2">
                  覆盖 A 股与港股全部在册标的，按申万一级 → 二级行业排序；点击任意行查看详情及 AH 对照。
                </p>
              </div>
              <MarketFilterBar value={market} onChange={setMarket} counts={allCounts} />
            </div>
            <StockList key={market} items={allFiltered} onSelectStock={setDrawerStock} emptyText="当前筛选下暂无标的" />
          </div>
        ) : selectedL1 !== null ? (
          <IndustryDetail
            l1Idx={selectedL1}
            l2Idx={selectedL2}
            market={market}
            onMarketChange={setMarket}
            onBack={() => {
              setSelectedL1(null);
              setSelectedL2(null);
              scrollTop();
            }}
            onSelectL1={(l1) => {
              setSelectedL1(l1);
              setSelectedL2(null);
              scrollTop();
            }}
            onSelectL2={setSelectedL2}
            onOpenStock={setDrawerStock}
            onOpenGraph={goGraph}
            onOpenAll={goAll}
          />
        ) : (
          <IndustryHome
            onSelectL1={(l1) => {
              setSelectedL1(l1);
              setSelectedL2(null);
              setMarket("all");
              scrollTop();
            }}
            onOpenAll={goAll}
          />
        )}
      </main>

      <footer className="mx-auto max-w-[1400px] px-4 pb-10 text-[11px] leading-5 text-ink-3 sm:px-6">
        数据来源：{DATA_SOURCE}。分类口径：申万 2021 一级 / 二级行业；港股按 F10 行业映射到同一套申万体系，A+H 两地上市公司沿用 A 股分类。
        数据保存在本地（src/data/stocks.json），支持离线搜索。本工具仅供行业研究参考，不构成任何投资建议。
      </footer>

      <StockDrawer
        stockIdx={drawerStock}
        onClose={() => setDrawerStock(null)}
        onOpenStock={setDrawerStock}
        onGoIndustry={goIndustry}
      />
    </div>
  );
}

// ---------- 市场筛选条 ----------

function MarketFilterBar({
  value,
  onChange,
  counts,
}: {
  value: MarketFilter;
  onChange: (m: MarketFilter) => void;
  counts: Record<MarketFilter, number>;
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#e9ecf1] p-1" role="tablist" aria-label="市场筛选">
      {MARKET_OPTIONS.map((opt) => {
        const active = value === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.key)}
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
  );
}

// ---------- 搜索结果 ----------

function SearchResultsView({
  query,
  search,
  onOpenStock,
  onClear,
  onSetQuery,
  onGoIndustry,
}: {
  query: string;
  search: ReturnType<typeof searchStocks>;
  onOpenStock: (idx: number) => void;
  onClear: () => void;
  onSetQuery: (text: string) => void;
  onGoIndustry: (l1Idx: number, l2Idx: number | null) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">搜索结果</h2>
          <p className="mt-1 text-sm text-ink-2">
            “<span className="font-medium text-ink">{query}</span>” 命中{" "}
            <span className="font-semibold tabular-nums text-ink">{search.stocks.length}</span> 只标的
            {search.industries.length > 0 && (
              <>
                ，以及 <span className="font-semibold tabular-nums text-ink">{search.industries.length}</span> 个行业
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 py-1.5 text-xs text-ink-2 transition-colors hover:border-brand hover:text-brand"
        >
          清除搜索 <span aria-hidden>×</span>
        </button>
      </div>

      {search.industries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-hairline bg-surface px-4 py-3">
          <span className="mr-1 text-xs font-medium text-ink-2">匹配的行业</span>
          {search.industries.map((hit) => (
            <button
              key={`${hit.type}-${hit.idx}`}
              type="button"
              onClick={() => {
                if (hit.type === "l1") onGoIndustry(hit.idx, null);
                else onGoIndustry(L2_L1[hit.idx], hit.idx);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-2.5 py-1 text-xs transition-colors hover:border-brand hover:bg-[#f3f8fe]"
            >
              <span className="rounded bg-soft px-1 py-0.5 text-[10px] text-ink-2">{hit.type === "l1" ? "一级" : "二级"}</span>
              <span className="font-medium text-ink">{hit.name}</span>
              <span className="tabular-nums text-ink-3">{hit.count} 只</span>
            </button>
          ))}
        </div>
      )}

      {search.stocks.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface px-6 py-14 text-center">
          <div className="text-sm text-ink-2">
            没有找到匹配 “<span className="font-medium text-ink">{query}</span>” 的标的
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSetQuery(s)}
                className="rounded-full border border-hairline px-3 py-1 text-xs text-ink-2 transition-colors hover:border-brand hover:text-brand"
              >
                {s}
              </button>
            ))}
          </div>
          <div className="mt-4 text-xs text-ink-3">
            支持股票代码（300750）、中文简称（茅台）、拼音首字母（gzmt）或全拼（guizhoumaotai），以及行业名称
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
            <span className="inline-flex items-center gap-1"><MarketBadge market="A" /> A 股</span>
            <span className="inline-flex items-center gap-1"><MarketBadge market="H" /> 港股</span>
            <span className="inline-flex items-center gap-1"><AhTag /> 两地上市</span>
            <span>· 按相关度排序，点击行查看详情</span>
          </div>
          <StockList key={query} items={search.stocks} onSelectStock={onOpenStock} />
        </>
      )}
    </div>
  );
}
