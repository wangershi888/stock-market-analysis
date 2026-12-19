// 标的深度分析 · 数据抓取脚本
// 用法: node .claude/skills/stock-analysis/scripts/fetch-financials.mjs <A股代码|港股代码|简称> [--refresh]
//
// 数据源：东方财富 F10 财报接口（datacenter / emweb）+ 行情（push2 / push2his）
// 输出：reports/<code>/data.json

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../../..");
const CACHE_TTL_MS = 12 * 3600 * 1000;

const UA = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  Referer: "https://emweb.securities.eastmoney.com/",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

async function getJson(url, headers = {}, tries = 4) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const text = await r.text();
      return JSON.parse(text);
    } catch (e) {
      lastErr = e;
      await sleep(700 * (i + 1));
    }
  }
  throw lastErr;
}

// ---------- 1. 解析标的 ----------

function resolveTarget(input) {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/stocks.json"), "utf8"));
  const l1 = data.l1, l2 = data.l2;
  const stocks = data.stocks.map((r) => ({
    code: r[0], name: r[1], market: r[2], exchange: r[3],
    l1: l1[r[4]], l2: l2[r[5]][0], ah: r[6],
  }));
  const byCode = new Map(stocks.map((s) => [s.code, s]));
  const q = String(input).trim();
  let hit = byCode.get(q);
  if (!hit) {
    const named = stocks.filter((s) => s.name === q);
    hit = named.find((s) => s.market === "A") ?? named[0];
  }
  if (!hit) {
    const fuzzy = stocks.filter((s) => s.name.includes(q));
    hit = fuzzy.find((s) => s.market === "A") ?? fuzzy[0];
  }
  if (!hit) throw new Error(`未在本地标的库中找到: ${input}`);
  let aStock = hit;
  if (hit.market === "H") {
    if (!hit.ah) throw new Error(`${hit.code} ${hit.name} 是港股且没有 A 股对照，当前仅支持 A 股（A+H 公司自动使用 A 股财报）`);
    aStock = byCode.get(hit.ah);
  }
  const hkStock = aStock.ah ? byCode.get(aStock.ah) : null;
  return { a: aStock, hk: hkStock ?? null, l1: aStock.l1, l2: aStock.l2 };
}

// ---------- 2. 抓取函数 ----------

function secucode(code) {
  return `${code}.${code.startsWith("6") ? "SH" : code.startsWith("0") || code.startsWith("3") ? "SZ" : "BJ"}`;
}

async function dc(reportName, sc, extra = {}) {
  const u = new URL("https://datacenter.eastmoney.com/securities/api/data/v1/get");
  const q = {
    reportName, columns: "ALL", pageNumber: 1, pageSize: 500,
    filter: `(SECUCODE="${sc}")`, sortColumns: "REPORT_DATE", sortTypes: -1, ...extra,
  };
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, String(v));
  for (let t = 0; t < 4; t++) {
    try {
      const j = await getJson(u.toString());
      if (j.success && j.result) return j.result.data ?? [];
      if (j.code === 9201 || j.message === "返回数据为空") return [];
      if (j.code === 9501) return null; // 报表配置不存在
    } catch { /* retry */ }
    await sleep(600 * (t + 1));
  }
  return null;
}

async function f10Page(page, emCode) {
  const url = `https://emweb.securities.eastmoney.com/PC_HSF10/${page}/PageAjax?code=${emCode}`;
  for (let t = 0; t < 4; t++) {
    try { return await getJson(url); } catch { await sleep(600 * (t + 1)); }
  }
  return {};
}

async function fetchKline(code, market) {
  const secid = `${market}.${code}`;
  const beg = new Date(Date.now() - 6.2 * 365 * 86400 * 1000).toISOString().slice(0, 10).replace(/-/g, "");
  const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&fields1=f1,f2&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61&klt=101&fqt=0&beg=${beg}&end=20500101&lmt=1000000`;
  for (let t = 0; t < 4; t++) {
    try {
      const j = await getJson(url, {}, 1);
      const kl = j?.data?.klines;
      if (Array.isArray(kl) && kl.length) {
        return kl.map((line) => {
          const p = line.split(",");
          // date, open, close, high, low, volume, amount, amplitude, pct, change, turnover
          return { date: p[0], open: +p[1], close: +p[2], high: +p[3], low: +p[4], volume: +p[5], amount: +p[6], pct: +p[8] };
        });
      }
    } catch { /* retry */ }
    await sleep(800 * (t + 1));
  }
  throw new Error("获取历史 K 线失败（push2his 可能被限流，稍后重试）");
}

async function fetchQuote(code, market) {
  const secid = `${market}.${code}`;
  const fields = "f43,f44,f45,f46,f47,f48,f57,f58,f60,f84,f85,f116,f117,f162,f167,f168,f169,f170";
  const url = `https://push2.eastmoney.com/api/qt/stock/get?secid=${secid}&fields=${fields}`;
  for (let t = 0; t < 3; t++) {
    try {
      const j = await getJson(url, {}, 1);
      const d = j?.data;
      if (d && typeof d.f43 === "number") {
        const scale = market === 116 ? 1000 : 100; // 港股报价为 3 位小数，A 股为 2 位
        return {
          price: d.f43 / scale, prevClose: num(d.f60) != null ? d.f60 / scale : null,
          changePct: num(d.f170) != null ? d.f170 / 100 : null,
          high: num(d.f44) != null ? d.f44 / scale : null, low: num(d.f45) != null ? d.f45 / scale : null,
          peDynamic: num(d.f162) != null ? d.f162 / 100 : null, pb: num(d.f167) != null ? d.f167 / 100 : null,
          totalMarketCap: num(d.f116), floatMarketCap: num(d.f117), totalShares: num(d.f84),
        };
      }
    } catch { /* retry */ }
    await sleep(700 * (t + 1));
  }
  return null;
}

// ---------- 3. 派生计算 ----------

const qLabel = (d) => {
  const m = String(d).slice(5, 7);
  return m === "03" ? "Q1" : m === "06" ? "Q2" : m === "09" ? "Q3" : "Q4";
};
const periodOf = (d) => `${String(d).slice(0, 4)}${qLabel(d)}`;
const prevQuarterDate = (d) => {
  const y = +String(d).slice(0, 4), m = String(d).slice(5, 7);
  if (m === "06") return `${y}-03-31`;
  if (m === "09") return `${y}-06-30`;
  if (m === "12") return `${y}-09-30`;
  return null;
};
const prevYearDate = (d) => `${+String(d).slice(0, 4) - 1}${String(d).slice(4)}`;

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function computeStats(values) {
  const v = values.filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const r = (x) => (x == null ? null : Math.round(x * 1000) / 1000);
  return {
    min: r(v[0]), p10: r(percentile(v, 0.1)), p25: r(percentile(v, 0.25)),
    median: r(percentile(v, 0.5)), mean: r(v.reduce((a, b) => a + b, 0) / v.length),
    p75: r(percentile(v, 0.75)), p90: r(percentile(v, 0.9)), max: r(v[v.length - 1]),
    count: v.length,
  };
}

// ---------- 4. 主流程 ----------

async function main() {
  const args = process.argv.slice(2);
  const input = args.find((a) => !a.startsWith("--"));
  const refresh = args.includes("--refresh");
  if (!input) {
    console.error("用法: node fetch-financials.mjs <代码或简称> [--refresh]");
    process.exit(1);
  }
  const { a: target, hk, l1, l2 } = resolveTarget(input);
  const code = target.code;
  const outDir = path.join(ROOT, "reports", code);
  const outFile = path.join(outDir, "data.json");

  if (!refresh && fs.existsSync(outFile)) {
    const stat = fs.statSync(outFile);
    const cached = JSON.parse(fs.readFileSync(outFile, "utf8"));
    if (Date.now() - stat.mtimeMs < CACHE_TTL_MS && cached.quote?.price) {
      printSummary(cached, "使用缓存（12 小时内）");
      return;
    }
  }

  const sc = secucode(code);
  const emCode = (target.exchange === "SH" ? "SH" : target.exchange === "SZ" ? "SZ" : "BJ") + code;
  console.log(`[1/7] 抓取 ${code} ${target.name} 公司概况与主营构成 ...`);
  const [survey, biz, bonus] = await Promise.all([
    f10Page("CompanySurvey", emCode),
    f10Page("BusinessAnalysis", emCode),
    f10Page("BonusFinancing", emCode),
  ]);
  const jbzl = survey?.jbzl?.[0] ?? {};
  const fxxg = survey?.fxxg?.[0] ?? {};

  console.log("[2/7] 抓取主要财务指标与三张报表 ...");
  const main = (await dc("RPT_F10_FINANCE_MAINFINADATA", sc)) ?? [];
  if (!main.length) throw new Error("未获取到财务指标数据");
  const orgType = main[0].ORG_TYPE || "通用";
  const prefixMap = { 银行: "B", 保险: "I", 证券: "S", 通用: "G" };
  const prefixes = [...new Set([prefixMap[orgType] ?? "G", "G", "B", "I", "S"])];
  let income = null, balance = null, cashflow = null, usedPrefix = null;
  for (const p of prefixes) {
    const [inc, bal, cf] = await Promise.all([
      dc(`RPT_F10_FINANCE_${p}INCOME`, sc),
      dc(`RPT_F10_FINANCE_${p}BALANCE`, sc),
      dc(`RPT_F10_FINANCE_${p}CASHFLOW`, sc),
    ]);
    if (inc?.length && bal?.length && cf?.length) {
      income = inc; balance = bal; cashflow = cf; usedPrefix = p; break;
    }
    if (!income && inc?.length) income = inc;
    if (!balance && bal?.length) balance = bal;
    if (!cashflow && cf?.length) cashflow = cf;
  }
  if (!income || !balance || !cashflow) throw new Error("三张报表数据不完整，无法继续");
  const isBank = orgType === "银行";
  const isInsurance = orgType === "保险";
  const isBroker = orgType === "证券";

  console.log("[3/7] 抓取历史 K 线与实时行情 ...");
  const market = code.startsWith("6") ? 1 : 0;
  const kline = await fetchKline(code, market);
  let quote = await fetchQuote(code, market);
  const lastBar = kline[kline.length - 1];
  const y1 = kline.filter((k) => k.date >= `${+lastBar.date.slice(0, 4) - 1}${lastBar.date.slice(4)}`);
  const quoteFallback = !quote;
  if (!quote) {
    quote = {
      price: lastBar.close, prevClose: kline[kline.length - 2]?.close ?? null, changePct: lastBar.pct,
      high: lastBar.high, low: lastBar.low, peDynamic: null, pb: null, totalMarketCap: null, floatMarketCap: null,
      totalShares: null,
    };
  }
  if (!quote.totalShares && num(main[0].TOTAL_SHARE)) quote.totalShares = main[0].TOTAL_SHARE;
  if (!quote.totalShares && quote.totalMarketCap) quote.totalShares = quote.totalMarketCap / quote.price;
  let hkQuote = null;
  if (hk) {
    const hq = await fetchQuote(hk.code, 116);
    if (hq) hkQuote = { code: hk.code, name: hk.name, price: hq.price, changePct: hq.changePct, marketCapHkd: hq.totalMarketCap };
  }
  const priceDate = lastBar.date;
  const high52 = Math.max(...y1.map((k) => k.high));
  const low52 = Math.min(...y1.map((k) => k.low));

  // ---- 索引报表 ----
  const byDate = (rows) => new Map((rows ?? []).map((r) => [String(r.REPORT_DATE).slice(0, 10), r]));
  const mainBy = byDate(main), incBy = byDate(income), balBy = byDate(balance), cfBy = byDate(cashflow);
  const mainDatesDesc = [...mainBy.keys()].sort().reverse();
  const latestDate = mainDatesDesc[0];
  const quarters20 = mainDatesDesc.slice(0, 20).sort(); // 20 个季度（近 5 年），升序

  // 累计值 -> 单季值
  const singleFromCum = (cumMap, d) => {
    const cur = cumMap.get(d);
    if (cur == null) return null;
    const prev = prevQuarterDate(d);
    if (!prev) return cur;
    const p = cumMap.get(prev);
    return p != null ? cur - p : null;
  };
  const ttmFromCum = (cumMap, d) => {
    const cur = cumMap.get(d);
    if (cur == null) return null;
    if (String(d).slice(5, 7) === "12") return cur;
    const fyPrev = cumMap.get(prevYearDate(d).slice(0, 4) + "-12-31");
    const samePrev = cumMap.get(prevYearDate(d));
    if (fyPrev == null || samePrev == null) return null;
    return cur + fyPrev - samePrev;
  };
  // 指标提取
  const revenueCumMap = new Map();
  const netProfitCumMap = new Map();
  const deductCumMap = new Map();
  const interestIncomeCumMap = new Map();
  const interestExpenseCumMap = new Map();
  const feeIncomeCumMap = new Map();
  const feeExpenseCumMap = new Map();
  const feeNiCumMap = new Map();
  const operateCostCumMap = new Map();
  const manageExpenseCumMap = new Map();
  const salesExpenseCumMap = new Map();
  const rdExpenseCumMap = new Map();
  for (const [d, r] of incBy) {
    const rev = num(r.OPERATE_INCOME) ?? num(r.TOTAL_OPERATE_INCOME) ?? num(mainBy.get(d)?.TOTALOPERATEREVE);
    if (rev != null) revenueCumMap.set(d, rev);
    const np = num(r.PARENT_NETPROFIT) ?? num(mainBy.get(d)?.PARENTNETPROFIT);
    if (np != null) netProfitCumMap.set(d, np);
    const ded = num(r.DEDUCT_PARENT_NETPROFIT) ?? num(mainBy.get(d)?.KCFJCXSYJLR);
    if (ded != null) deductCumMap.set(d, ded);
    for (const [field, map] of [
      ["INTEREST_INCOME", interestIncomeCumMap], ["INTEREST_EXPENSE", interestExpenseCumMap],
      ["FEE_COMMISSION_INCOME", feeIncomeCumMap], ["FEE_COMMISSION_EXPENSE", feeExpenseCumMap],
      ["FEE_COMMISSION_NI", feeNiCumMap], ["OPERATE_COST", operateCostCumMap],
      ["BUSINESS_MANAGE_EXPENSE", manageExpenseCumMap], ["MANAGE_EXPENSE", manageExpenseCumMap], ["SALE_EXPENSE", salesExpenseCumMap],
      ["RESEARCH_EXPENSE", rdExpenseCumMap],
    ]) {
      const v = num(r[field]);
      if (v != null) map.set(d, v);
    }
  }
  // 现金流
  const ocfCumMap = new Map();
  const salesCashCumMap = new Map(); // 通用：销售商品、提供劳务收到的现金；银行：收取利息、手续费及佣金的现金
  for (const [, r] of cfBy) {
    const d = String(r.REPORT_DATE).slice(0, 10);
    const ocf = num(r.NETCASH_OPERATE);
    if (ocf != null) ocfCumMap.set(d, ocf);
    const sc2 = isBank ? num(r.RECEIVE_INTEREST_COMMISSION) : num(r.SALES_SERVICES);
    if (sc2 != null) salesCashCumMap.set(d, sc2);
  }
  // EPS / BPS 累计（来自 MAINFINADATA，历史更长）
  const epsCumMap = new Map(), bpsMap = new Map();
  for (const [d, r] of mainBy) {
    const e = num(r.EPSJB); if (e != null) epsCumMap.set(d, e);
    const b = num(r.BPS); if (b != null) bpsMap.set(d, b);
  }
  const epsTtmAt = (d) => {
    if (String(d).slice(5, 7) === "12") return epsCumMap.get(d) ?? null;
    const cur = epsCumMap.get(d), fyPrev = epsCumMap.get(`${+String(d).slice(0, 4) - 1}-12-31`), samePrev = epsCumMap.get(prevYearDate(d));
    return cur != null && fyPrev != null && samePrev != null ? cur + fyPrev - samePrev : null;
  };

  // 单季序列（用于同比需要更早的数据）
  const allDatesAsc = [...mainBy.keys()].sort();
  const singleRev = new Map(allDatesAsc.map((d) => [d, singleFromCum(revenueCumMap, d)]));
  const singleNp = new Map(allDatesAsc.map((d) => [d, singleFromCum(netProfitCumMap, d)]));
  const yoyOf = (singleMap, d) => {
    const cur = singleMap.get(d), prev = singleMap.get(prevYearDate(d));
    return cur != null && prev != null && prev > 0 ? ((cur - prev) / prev) * 100 : null;
  };

  // 季度数组（升序，20 个季度）
  const quarters = quarters20.map((d) => {
    const m = mainBy.get(d) ?? {};
    const rev = singleRev.get(d), np = singleNp.get(d);
    const ded = singleFromCum(deductCumMap, d);
    const ocf = singleFromCum(ocfCumMap, d);
    const cash = singleFromCum(salesCashCumMap, d);
    const revCum = revenueCumMap.get(d), npCum = netProfitCumMap.get(d);
    const qNum = qLabel(d) === "Q1" ? 1 : qLabel(d) === "Q2" ? 2 : qLabel(d) === "Q3" ? 3 : 4;
    const roeCum = num(m.ROEJQ);
    const roeAnnualized = roeCum != null ? (roeCum * 4) / qNum : null;
    const manageCum = manageExpenseCumMap.get(d), revCumForRatio = revenueCumMap.get(d);
    const base = {
      period: periodOf(d), reportDate: d, noticeDate: m.NOTICE_DATE ? String(m.NOTICE_DATE).slice(0, 10) : null,
      reportName: m.REPORT_DATE_NAME ?? null,
      revenue: rev, revenueYoy: rev != null ? yoyOf(singleRev, d) : null,
      netProfit: np, netProfitYoy: np != null ? yoyOf(singleNp, d) : null,
      deductNetProfit: ded, deductNetProfitYoy: ded != null ? yoyOf(new Map(allDatesAsc.map((x) => [x, singleFromCum(deductCumMap, x)])), d) : null,
      operatingCashFlow: ocf,
      cashInflow: cash, // 主营收现
      epsCum: num(m.EPSJB), epsTtm: epsTtmAt(d), bps: num(m.BPS),
      roeCum, roeAnnualized,
      netMargin: num(m.XSJLL), grossMargin: num(m.XSMLL),
      debtRatio: num(m.ZCFZL),
      revenueCum: revCum, netProfitCum: npCum,
    };
    if (isBank) {
      Object.assign(base, {
        nim: num(m.NET_INTEREST_MARGIN), netInterestSpread: num(m.NET_INTEREST_SPREAD),
        npl: num(m.NONPERLOAN), provisionCoverage: num(m.BLDKBBL), provisionRatio: num(m.LOAN_PROVISION_RATIO),
        coreTier1: num(m.HXYJBCZL), capAdequacy: num(m.NEWCAPITALADER),
        totalDeposits: num(m.TOTALDEPOSITS), grossLoans: num(m.GROSSLOANS), loanDepositRatio: num(m.LTDRR),
        costIncomeRatio: manageCum != null && revCumForRatio ? (manageCum / revCumForRatio) * 100 : null,
        netInterestIncomeCum: num(incBy.get(d)?.INTEREST_NI) ?? (() => { const ii = interestIncomeCumMap.get(d), ie = interestExpenseCumMap.get(d); return ii != null && ie != null ? ii - ie : null; })(),
        netFeeIncomeCum: feeNiCumMap.get(d) ?? (() => { const fi = feeIncomeCumMap.get(d), fe = feeExpenseCumMap.get(d); return fi != null && fe != null ? fi - fe : null; })(),
      });
    } else if (!isBank && !isInsurance && !isBroker) {
      const oc = operateCostCumMap.get(d), rv = revenueCumMap.get(d);
      base.costOfRevenueCum = oc;
      base.grossMarginCalc = oc != null && rv ? ((rv - oc) / rv) * 100 : null;
    }
    return base;
  });

  // 年度汇总（完整年度 + 最新 TTM）
  const years = [...new Set(quarters.map((q) => q.reportDate.slice(0, 4)))].filter((y) => y !== latestDate.slice(0, 4));
  const annual = years.map((y) => {
    const d = `${y}-12-31`;
    const m = mainBy.get(d) ?? {};
    return {
      year: y, reportDate: d,
      revenue: revenueCumMap.get(d), revenueYoy: num(m.TOTALOPERATEREVETZ),
      netProfit: netProfitCumMap.get(d), netProfitYoy: num(m.PARENTNETPROFITTZ),
      deductNetProfit: deductCumMap.get(d),
      operatingCashFlow: ocfCumMap.get(d),
      eps: num(m.EPSJB), bps: num(m.BPS), roe: num(m.ROEJQ),
      grossMargin: num(m.XSMLL), netMargin: num(m.XSJLL), debtRatio: num(m.ZCFZL),
    };
  });
  // TTM（最近四个季度单季之和）
  const last4 = quarters.slice(-4);
  const sumField = (arr, f) => arr.every((x) => x[f] != null) ? arr.reduce((s, x) => s + x[f], 0) : null;
  const ttmRevenue = sumField(last4, "revenue");
  const ttmNetProfit = sumField(last4, "netProfit");
  const ttmDeduct = sumField(last4, "deductNetProfit");
  const ttmOcf = sumField(last4, "operatingCashFlow");
  const ttmCashInflow = sumField(last4, "cashInflow");
  const latestQ = quarters[quarters.length - 1];
  const ttm = {
    periodEnd: latestDate, revenue: ttmRevenue, netProfit: ttmNetProfit, deductNetProfit: ttmDeduct,
    operatingCashFlow: ttmOcf, cashInflow: ttmCashInflow,
    eps: epsTtmAt(latestDate),
    netMargin: ttmRevenue && ttmNetProfit != null ? (ttmNetProfit / ttmRevenue) * 100 : null,
    cashToRevenue: ttmRevenue && ttmCashInflow != null ? ttmCashInflow / ttmRevenue : null,
    roeAnnualized: latestQ.roeAnnualized,
  };
  if (years.length >= 1) {
    const prevYear = annual[annual.length - 1];
    ttm.revenueYoy = prevYear.revenue ? ((ttmRevenue - prevYear.revenue) / prevYear.revenue) * 100 : null;
    ttm.netProfitYoy = prevYear.netProfit ? ((ttmNetProfit - prevYear.netProfit) / prevYear.netProfit) * 100 : null;
  }

  // 资产负债结构（最新报告期）
  const balRowsDesc = [...balBy.keys()].sort().reverse();
  const latestBalDate = balRowsDesc[0];
  const b0 = balBy.get(latestBalDate) ?? {};
  let balanceSummary;
  if (isBank) {
    const totalAssets = num(b0.TOTAL_ASSETS), totalLiab = num(b0.TOTAL_LIABILITIES);
    const loans = num(b0.LOAN_ADVANCE);
    const fv = (num(b0.FVTPL_FINASSET) ?? 0) + (num(b0.TRADE_FINASSET) ?? 0) + (num(b0.TRADE_FINASSET_NOTFVTPL) ?? 0);
    const bondInv = (num(b0.CREDITOR_INVEST) ?? 0) + (num(b0.OTHER_CREDITOR_INVEST) ?? 0) + (num(b0.AMORTIZE_COST_FINASSET) ?? 0) + (num(b0.HOLD_MATURITY_INVEST) ?? 0) + (num(b0.AVAILABLE_SALE_FINASSET) ?? 0);
    const fvtoci = num(b0.FVTOCI_FINASSET) ?? 0;
    const finInvest = fv + bondInv + fvtoci + (num(b0.OTHER_EQUITY_INVEST) ?? 0);
    const cashPbc = num(b0.CASH_DEPOSIT_PBC) ?? 0;
    const interbank = (num(b0.DEPOSIT_INTERBANK) ?? 0) + (num(b0.LEND_FUND) ?? 0) + (num(b0.BUY_RESALE_FINASSET) ?? 0);
    const otherAssets = totalAssets != null ? Math.max(0, totalAssets - (loans ?? 0) - finInvest - cashPbc - interbank) : null;
    const deposits = num(b0.ACCEPT_DEPOSIT);
    const interbankLiab = (num(b0.IOFI_DEPOSIT) ?? 0) + (num(b0.BORROW_FUND) ?? 0) + (num(b0.SELL_REPO_FINASSET) ?? 0);
    const bondsPayable = (num(b0.BOND_PAYABLE) ?? 0) + (num(b0.SUBBOND_PAYABLE) ?? 0);
    const otherLiab = totalLiab != null ? Math.max(0, totalLiab - (deposits ?? 0) - interbankLiab - bondsPayable) : null;
    balanceSummary = {
      reportDate: latestBalDate, totalAssets, totalLiabilities: totalLiab,
      totalEquity: num(b0.TOTAL_EQUITY), parentEquity: num(b0.TOTAL_PARENT_EQUITY),
      loans, deposits, debtRatio: num(mainBy.get(latestBalDate)?.ZCFZL),
      assetBreakdown: [
        { name: "贷款和垫款", value: loans }, { name: "金融投资", value: finInvest },
        { name: "现金及存放央行", value: cashPbc }, { name: "同业及拆出资金", value: interbank },
        { name: "其他资产", value: otherAssets },
      ].filter((x) => x.value != null && x.value > 0),
      liabilityBreakdown: [
        { name: "吸收存款", value: deposits }, { name: "同业存放及拆入", value: interbankLiab },
        { name: "应付债券", value: bondsPayable }, { name: "其他负债", value: otherLiab },
      ].filter((x) => x.value != null && x.value > 0),
    };
  } else {
    const totalAssets = num(b0.TOTAL_ASSETS), totalLiab = num(b0.TOTAL_LIABILITIES);
    const monetary = num(b0.MONETARYFUNDS);
    const intDebt = (num(b0.SHORT_LOAN) ?? 0) + (num(b0.NONCURRENT_LIAB_1YEAR) ?? 0) + (num(b0.LONG_LOAN) ?? 0) + (num(b0.BOND_PAYABLE) ?? 0) + (num(b0.SHORT_BOND_PAYABLE) ?? 0);
    const assetBreakdown = [
      { name: "货币资金", value: monetary }, { name: "应收账款", value: num(b0.ACCOUNTS_RECE) },
      { name: "存货", value: num(b0.INVENTORY) }, { name: "固定资产", value: num(b0.FIXED_ASSET) },
      { name: "其他资产", value: totalAssets != null ? Math.max(0, totalAssets - (monetary ?? 0) - (num(b0.ACCOUNTS_RECE) ?? 0) - (num(b0.INVENTORY) ?? 0) - (num(b0.FIXED_ASSET) ?? 0)) : null },
    ].filter((x) => x.value != null && x.value > 0);
    const liabilityBreakdown = [
      { name: "有息负债(借款+债券)", value: intDebt },
      { name: "应付账款及票据", value: (num(b0.ACCOUNTS_PAYABLE) ?? 0) + (num(b0.NOTE_ACCOUNTS_PAYABLE) ?? 0) || num(b0.ACCOUNTS_PAYABLE) },
      { name: "合同负债/预收", value: (num(b0.CONTRACT_LIAB) ?? 0) + (num(b0.ADVANCE_RECEIVABLES) ?? 0) || num(b0.ADVANCE_RECEIVABLES) },
      { name: "其他负债", value: totalLiab != null ? Math.max(0, totalLiab - intDebt) : null },
    ].filter((x) => x.value != null && x.value > 0);
    balanceSummary = {
      reportDate: latestBalDate, totalAssets, totalLiabilities: totalLiab,
      totalEquity: num(b0.TOTAL_EQUITY), parentEquity: num(b0.TOTAL_PARENT_EQUITY),
      monetaryFunds: monetary, interestBearingDebt: intDebt,
      debtRatio: num(mainBy.get(latestBalDate)?.ZCFZL),
      assetBreakdown, liabilityBreakdown,
    };
  }

  // 主营构成
  const zyg = biz?.zygcfx ?? [];
  const compByDate = new Map();
  for (const r of zyg) {
    const d = String(r.REPORT_DATE).slice(0, 10);
    if (!compByDate.has(d)) compByDate.set(d, { type1: [], type2: [], type3: [] });
    const row = {
      name: r.ITEM_NAME, income: num(r.MAIN_BUSINESS_INCOME), ratio: num(r.MBI_RATIO) != null ? r.MBI_RATIO * 100 : null,
      cost: num(r.MAIN_BUSINESS_COST), grossMargin: num(r.GROSS_RPOFIT_RATIO) != null ? r.GROSS_RPOFIT_RATIO * 100 : null,
    };
    const bucket = r.MAINOP_TYPE === "1" ? "type1" : r.MAINOP_TYPE === "2" ? "type2" : r.MAINOP_TYPE === "3" ? "type3" : null;
    if (bucket) compByDate.get(d)[bucket].push(row);
  }
  const compPeriods = [...compByDate.entries()].sort((x, y) => y[0].localeCompare(x[0])).slice(0, 6).map(([date, v]) => ({
    date, label: `${date.slice(0, 4)}${date.slice(5, 7) === "06" ? "H1" : "FY"}`,
    byIndustry: v.type1.sort((a, b) => (b.income ?? 0) - (a.income ?? 0)),
    byProduct: v.type2.sort((a, b) => (b.income ?? 0) - (a.income ?? 0)),
    byRegion: v.type3.sort((a, b) => (b.income ?? 0) - (a.income ?? 0)),
  }));
  const latestComp = compPeriods[0] ?? null;

  // 分红
  const divEvents = (bonus?.fhyx ?? []).map((r) => {
    const plan = r.IMPL_PLAN_PROFILE || "";
    const m = plan.match(/10\s*派\s*([\d.]+)/);
    const dps = m ? parseFloat(m[1]) / 10 : null;
    return {
      noticeDate: r.NOTICE_DATE ? String(r.NOTICE_DATE).slice(0, 10) : null,
      exDate: r.EX_DIVIDEND_DATE ? String(r.EX_DIVIDEND_DATE).slice(0, 10) : null,
      plan, progress: r.ASSIGN_PROGRESS, dps,
    };
  });
  const cutoff12 = new Date(new Date(priceDate).getTime() - 365 * 86400 * 1000).toISOString().slice(0, 10);
  const ttmEvents = divEvents.filter((e) => e.dps != null && e.exDate && e.exDate <= priceDate && e.exDate > cutoff12);
  const ttmDps = ttmEvents.reduce((s, e) => s + e.dps, 0);
  const pendingPlan = divEvents.find((e) => e.dps != null && !e.exDate && e.progress && /预案|股东大会/.test(e.progress));
  const dividend = {
    ttmDps: Math.round(ttmDps * 10000) / 10000,
    ttmYield: quote.price && ttmDps ? (ttmDps / quote.price) * 100 : null,
    ttmEvents, pendingPlan,
    events: divEvents.slice(0, 12),
    annual: bonus?.lnfhrz ?? [],
  };

  // 估值序列（月末收盘 + 当时已披露财报）
  const monthEnd = new Map();
  for (const k of kline) {
    if (k.date <= priceDate) monthEnd.set(k.date.slice(0, 7), k); // 每月最后一条覆盖
  }
  const fiveYearsAgo = `${+priceDate.slice(0, 4) - 5}${priceDate.slice(4)}`;
  const mainAsc = [...mainBy.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const ttmNetProfitAt = (d) => ttmFromCum(netProfitCumMap, d);
  const ttmRevenueAt = (d) => ttmFromCum(revenueCumMap, d);
  const shares = quote.totalShares ?? num(main[0].TOTAL_SHARE);
  const monthly = [];
  for (const k of monthEnd.values()) {
    if (k.date < fiveYearsAgo) continue;
    // 当时已披露的最新报告（按公告日）
    let cur = null;
    for (const [d, r] of mainAsc) {
      const nd = r.NOTICE_DATE ? String(r.NOTICE_DATE).slice(0, 10) : d;
      if (d <= k.date && nd <= k.date) cur = d;
    }
    if (!cur) continue;
    const epsTtm = epsTtmAt(cur), bps = bpsMap.get(cur);
    const npTtm = ttmNetProfitAt(cur), revTtm = ttmRevenueAt(cur);
    monthly.push({
      date: k.date, close: k.close,
      peTtm: epsTtm && epsTtm > 0 ? k.close / epsTtm : null,
      pb: bps && bps > 0 ? k.close / bps : null,
      marketCap: shares ? k.close * shares : null,
      revenueTtm: revTtm, netProfitTtm: npTtm,
    });
  }
  const latestBps = num(main[0].BPS);
  const curPe = ttm.eps && ttm.eps > 0 ? quote.price / ttm.eps : null;
  const curPb = latestBps ? quote.price / latestBps : null;
  const valuation = {
    priceDate,
    monthly,
    stats: {
      pe: computeStats(monthly.map((x) => x.peTtm)),
      pb: computeStats(monthly.map((x) => x.pb)),
      current: {
        price: quote.price, epsTtm: ttm.eps, bps: latestBps, peTtm: curPe, pb: curPb,
        marketCap: shares ? quote.price * shares : null,
        ttmDps: dividend.ttmDps, dividendYield: dividend.ttmYield,
      },
      pbPercentileNow: (() => {
        const v = monthly.map((x) => x.pb).filter((x) => typeof x === "number").sort((a, b) => a - b);
        if (!v.length || curPb == null) return null;
        return (v.filter((x) => x <= curPb).length / v.length) * 100;
      })(),
      pePercentileNow: (() => {
        const v = monthly.map((x) => x.peTtm).filter((x) => typeof x === "number").sort((a, b) => a - b);
        if (!v.length || curPe == null) return null;
        return (v.filter((x) => x <= curPe).length / v.length) * 100;
      })(),
    },
  };

  // 最近经营评述
  const jypsList = (biz?.jyps ?? []).slice().sort((a, b) => String(b.REPORT_DATE).localeCompare(String(a.REPORT_DATE)));
  const latestReview = jypsList[0] ?? null;

  const out = {
    meta: {
      code, name: target.name, market: "A", exchange: target.exchange,
      orgType, statementPrefix: usedPrefix,
      orgName: jbzl.ORG_NAME ?? `${target.name}股份有限公司`, orgNameEn: jbzl.ORG_NAME_EN ?? null,
      emIndustry: jbzl.EM2016 ?? null, csrcIndustry: jbzl.INDUSTRYCSRC1 ?? null,
      securitiesType: jbzl.SECURITY_TYPE ?? null,
      industry: { l1, l2 },
      ah: hk ? { code: hk.code, name: hk.name } : null,
      fetchedAt: new Date().toISOString().slice(0, 10),
      dataCutoff: priceDate,
      currency: "CNY",
      source: "东方财富 F10（datacenter / emweb） + push2 / push2his 行情",
      quoteFallback,
    },
    profile: {
      chairman: jbzl.CHAIRMAN ?? null, president: jbzl.PRESIDENT ?? null, secretary: jbzl.SECRETARY ?? null,
      website: jbzl.ORG_WEB ?? null, email: jbzl.ORG_EMAIL ?? null, phone: jbzl.ORG_TEL ?? null,
      address: jbzl.ADDRESS ?? null, province: jbzl.PROVINCE ?? null,
      employees: num(jbzl.EMP_NUM), regCapital: num(jbzl.REG_CAPITAL),
      listingDate: fxxg.LISTING_DATE ? String(fxxg.LISTING_DATE).slice(0, 10) : null,
      issuePrice: num(fxxg.ISSUE_PRICE), issueNum: num(fxxg.ISSUE_NUM),
      mainBusinessScope: biz?.zyfw?.[0]?.BUSINESS_SCOPE ?? null,
    },
    quote: {
      price: quote.price, prevClose: quote.prevClose, changePct: quote.changePct,
      high52, low52, totalShares: shares,
      totalMarketCap: quote.totalMarketCap ?? (shares ? quote.price * shares : null),
      floatMarketCap: quote.floatMarketCap, peDynamic: quote.peDynamic, pb: quote.pb,
      hk: hkQuote,
    },
    businessReview: latestReview ? { reportDate: String(latestReview.REPORT_DATE).slice(0, 10), text: latestReview.BUSINESS_REVIEW || "" } : null,
    composition: { periods: compPeriods, latest: latestComp },
    quarters, annual, ttm,
    balance: balanceSummary,
    dividend,
    valuation,
  };

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
  printSummary(out, "抓取完成");
}

function fmtYi(v) {
  if (v == null) return "—";
  return `${(v / 1e8).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} 亿`;
}

function printSummary(d, tag) {
  const s = d.valuation.stats;
  console.log(`\n=== ${tag}：${d.meta.name}（${d.meta.code}） ===`);
  console.log(`行业: ${d.meta.industry.l1} / ${d.meta.industry.l2} | 报表类型: ${d.meta.orgType}（前缀 ${d.meta.statementPrefix}）| AH: ${d.meta.ah ? d.meta.ah.code : "无"}`);
  console.log(`股价(${d.meta.dataCutoff}): ${d.quote.price} | 总股本: ${(d.quote.totalShares / 1e8).toFixed(2)} 亿 | 总市值: ${fmtYi(d.quote.totalMarketCap)}`);
  if (d.quote.hk) console.log(`H股 ${d.quote.hk.code}: ${d.quote.hk.price} HKD`);
  console.log(`TTM: 营收 ${fmtYi(d.ttm.revenue)}（同比 ${d.ttm.revenueYoy?.toFixed(2)}%）| 归母净利 ${fmtYi(d.ttm.netProfit)}（同比 ${d.ttm.netProfitYoy?.toFixed(2)}%）| EPS(TTM) ${d.ttm.eps}`);
  console.log(`估值: PE(TTM) ${s.current.peTtm?.toFixed(2)}（5年分位 ${d.valuation.stats.pePercentileNow?.toFixed(1)}%）| PB ${s.current.pb?.toFixed(2)}（分位 ${d.valuation.stats.pbPercentileNow?.toFixed(1)}%）| 股息率(TTM) ${d.dividend.ttmYield?.toFixed(2)}%`);
  console.log(`PE 5年: median ${s.pe?.median} / p25 ${s.pe?.p25} / p75 ${s.pe?.p75} / min ${s.pe?.min} / max ${s.pe?.max}`);
  console.log(`PB 5年: median ${s.pb?.median} / p25 ${s.pb?.p25} / p75 ${s.pb?.p75} / min ${s.pb?.min} / max ${s.pb?.max}`);
  console.log(`季度数: ${d.quarters.length}（${d.quarters[0].period} ~ ${d.quarters.at(-1).period}）| 年报数: ${d.annual.length} | 主营构成期数: ${d.composition.periods.length}`);
  const comp = d.composition.latest;
  if (comp?.byProduct?.length) console.log(`最新主营构成(${comp.date} 按业务): ${comp.byProduct.map((x) => `${x.name} ${x.ratio?.toFixed(1)}%`).join(" / ")}`);
  if (d.businessReview) console.log(`经营评述(${d.businessReview.reportDate}): ${d.businessReview.text.slice(0, 140)}...`);
  console.log(`数据文件: reports/${d.meta.code}/data.json`);
}

main().catch((e) => { console.error("抓取失败:", e.message || e); process.exit(1); });
