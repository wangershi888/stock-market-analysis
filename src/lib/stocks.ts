// 本地行情标的数据访问层：解析 src/data/stocks.json（由 scripts/fetch-data.mjs 生成）
// 数据完全离线可用，搜索在前端内存中完成（代码 / 简称 / 拼音首字母 / 全拼）。

import raw from "@/data/stocks.json";
import { LEADERS_BY_L1 } from "@/data/leaders";

export type Market = "A" | "H";
export type Exchange = "SH" | "SZ" | "BJ" | "HK";

export interface Stock {
  code: string;
  name: string;
  market: Market;
  exchange: Exchange;
  l1Idx: number;
  l2Idx: number;
  /** A+H 两地上市时，另一市场的代码；否则为空串 */
  ah: string;
  /** 拼音首字母（如 贵州茅台 -> gzmt） */
  pyInit: string;
  /** 全拼（如 guizhoumaotai） */
  pyFull: string;
}

export const L1_NAMES: string[] = raw.l1;
export const L2_NAMES: string[] = raw.l2.map((x) => x[0] as string);
export const L2_L1: number[] = raw.l2.map((x) => x[1] as number);
export const UPDATED_AT: string = raw.updatedAt;
export const DATA_SOURCE: string = raw.source;

export const STOCKS: Stock[] = raw.stocks.map((row) => {
  const [code, name, market, exchange, l1Idx, l2Idx, ah, pyInit, pyFull] = row as [
    string, string, Market, Exchange, number, number, string, string, string,
  ];
  return { code, name, market, exchange, l1Idx, l2Idx, ah, pyInit, pyFull };
});

export const STOCK_BY_CODE = new Map<string, number>(STOCKS.map((s, i) => [s.code, i]));

// ---------- 行业龙头标记（src/data/leaders.ts）----------
// 龙头排名：数字越小越靠前（按 L1 顺序 + 配置顺序）；A+H 两地上市的龙头自动同步标记另一市场代码。
const LEADER_RANK = new Map<number, number>();
/** 每个一级行业的核心龙头（按配置顺序；用于卡片速览与行业详情置顶条） */
export const L1_LEADER_STOCKS: number[][] = L1_NAMES.map(() => []);

{
  let rank = 0;
  for (let l1 = 0; l1 < L1_NAMES.length; l1++) {
    const codes = LEADERS_BY_L1[L1_NAMES[l1]];
    if (!codes || codes.length === 0) throw new Error(`leaders.ts 缺少一级行业的龙头配置: ${L1_NAMES[l1]}`);
    for (const code of codes) {
      const idx = STOCK_BY_CODE.get(code);
      if (idx === undefined) throw new Error(`leaders.ts 龙头代码不存在: ${L1_NAMES[l1]} / ${code}`);
      const s = STOCKS[idx];
      if (s.l1Idx !== l1) {
        throw new Error(`leaders.ts 龙头 ${code} ${s.name} 不属于 ${L1_NAMES[l1]}（实际属 ${L1_NAMES[s.l1Idx]}）`);
      }
      if (LEADER_RANK.has(idx)) continue;
      L1_LEADER_STOCKS[l1].push(idx);
      LEADER_RANK.set(idx, rank);
      if (s.ah) {
        const pairIdx = STOCK_BY_CODE.get(s.ah);
        if (pairIdx !== undefined && !LEADER_RANK.has(pairIdx)) LEADER_RANK.set(pairIdx, rank);
      }
      rank += 1;
    }
  }
}

export function isLeader(stockIdx: number): boolean {
  return LEADER_RANK.has(stockIdx);
}

export function leaderRank(stockIdx: number): number {
  return LEADER_RANK.get(stockIdx) ?? Number.POSITIVE_INFINITY;
}

/** 每个二级行业下的股票索引（龙头置顶，其余保持数据顺序：A 股在前、港股在后，各按代码升序） */
export const L2_STOCKS: number[][] = L2_NAMES.map(() => []);
/** 每个一级行业下的股票索引（龙头置顶） */
export const L1_STOCKS: number[][] = L1_NAMES.map(() => []);
/** 每个一级行业下的二级行业索引（按 L2 顺序） */
export const L1_L2S: number[][] = L1_NAMES.map(() => []);
/** 每个二级行业下的 A / H 数量 */
export const L2_MARKET_COUNTS: { a: number; h: number }[] = L2_NAMES.map(() => ({ a: 0, h: 0 }));
export const L1_MARKET_COUNTS: { a: number; h: number }[] = L1_NAMES.map(() => ({ a: 0, h: 0 }));

STOCKS.forEach((s, i) => {
  L2_STOCKS[s.l2Idx].push(i);
  L1_STOCKS[s.l1Idx].push(i);
  L2_MARKET_COUNTS[s.l2Idx][s.market === "A" ? "a" : "h"] += 1;
  L1_MARKET_COUNTS[s.l1Idx][s.market === "A" ? "a" : "h"] += 1;
});
L2_L1.forEach((l1, l2) => L1_L2S[l1].push(l2));

// 每个二级 / 一级行业内部：龙头按排名置顶，其余保持原有顺序（稳定排序）
const byLeaderThenOriginal = (a: number, b: number) => leaderRank(a) - leaderRank(b) || a - b;
L2_STOCKS.forEach((list) => list.sort(byLeaderThenOriginal));
L1_STOCKS.forEach((list) => list.sort(byLeaderThenOriginal));

const aCount = STOCKS.filter((s) => s.market === "A").length;
const hCount = STOCKS.length - aCount;
export const STATS = {
  total: STOCKS.length,
  aCount,
  hCount,
  ahPairs: STOCKS.filter((s) => s.ah && s.market === "A").length,
  l1Count: L1_NAMES.length,
  l2Count: L2_NAMES.length,
  updatedAt: UPDATED_AT,
};

export function exchangeLabel(ex: Exchange): string {
  switch (ex) {
    case "SH": return "上交所";
    case "SZ": return "深交所";
    case "BJ": return "北交所";
    case "HK": return "港交所";
  }
}

export function marketBadge(m: Market): string {
  return m === "A" ? "A" : "H";
}

export function marketFull(m: Market): string {
  return m === "A" ? "A股" : "港股";
}

export function boardLabel(s: Stock): string {
  if (s.exchange === "HK") return "港交所";
  if (s.code.startsWith("688") || s.code.startsWith("689")) return "科创板";
  if (s.code.startsWith("300") || s.code.startsWith("301") || s.code.startsWith("302")) return "创业板";
  if (s.exchange === "BJ") return "北交所";
  if (s.exchange === "SH") return "沪市主板";
  return "深市主板";
}

/** 板块 + 交易所的简洁描述（港股只显示一次“港交所”） */
export function boardSummary(s: Stock): string {
  return s.exchange === "HK" ? "港交所" : `${boardLabel(s)} · ${exchangeLabel(s.exchange)}`;
}

// ---------- 搜索 ----------

export interface IndustryHit {
  type: "l1" | "l2";
  idx: number;
  name: string;
  count: number;
}

export interface SearchResults {
  stocks: number[]; // 股票索引，按相关度排序
  industries: IndustryHit[];
}

const SEARCH_CACHE = new Map<string, SearchResults>();
const MAX_CACHE = 60;

/** 全局搜索：支持股票代码、中文简称、拼音首字母/全拼，同时命中行业名称 */
export function searchStocks(query: string): SearchResults {
  const q = query.trim().toLowerCase();
  if (!q) return { stocks: [], industries: [] };
  const cached = SEARCH_CACHE.get(q);
  if (cached) return cached;

  const industries: IndustryHit[] = [];
  L1_NAMES.forEach((name, idx) => {
    if (name.toLowerCase().includes(q)) industries.push({ type: "l1", idx, name, count: L1_STOCKS[idx].length });
  });
  L2_NAMES.forEach((name, idx) => {
    if (name.toLowerCase().replace(/Ⅱ/g, "ii").includes(q) || name.toLowerCase().includes(q)) {
      industries.push({ type: "l2", idx, name, count: L2_STOCKS[idx].length });
    }
  });

  const scored: { i: number; score: number }[] = [];
  for (let i = 0; i < STOCKS.length; i++) {
    const s = STOCKS[i];
    let score = 0;
    if (s.code === q) score = 210;
    else if (s.code.startsWith(q)) score = 160;
    else if (s.code.includes(q)) score = 120;

    if (s.name.toLowerCase().includes(q)) {
      score = Math.max(score, s.name.toLowerCase() === q ? 200 : s.name.toLowerCase().startsWith(q) ? 170 : 130);
    }
    if (s.pyInit) {
      if (s.pyInit === q) score = Math.max(score, 150);
      else if (s.pyInit.startsWith(q)) score = Math.max(score, 140);
      else if (s.pyInit.includes(q)) score = Math.max(score, 95);
    }
    if (s.pyFull) {
      if (s.pyFull === q) score = Math.max(score, 145);
      else if (s.pyFull.startsWith(q)) score = Math.max(score, 135);
      else if (s.pyFull.includes(q)) score = Math.max(score, 90);
    }
    if (score > 0) scored.push({ i, score });
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      leaderRank(a.i) - leaderRank(b.i) ||
      STOCKS[a.i].market.localeCompare(STOCKS[b.i].market) ||
      STOCKS[a.i].code.localeCompare(STOCKS[b.i].code),
  );

  const result: SearchResults = { stocks: scored.map((x) => x.i), industries };
  if (SEARCH_CACHE.size >= MAX_CACHE) SEARCH_CACHE.clear();
  SEARCH_CACHE.set(q, result);
  return result;
}

/** 按一级行业顺序、二级行业顺序排列的“全部标的”索引 */
export const ALL_STOCKS_ORDERED: number[] = (() => {
  const order: number[] = [];
  for (let l1 = 0; l1 < L1_NAMES.length; l1++) {
    for (const l2 of L1_L2S[l1]) order.push(...L2_STOCKS[l2]);
  }
  return order;
})();
