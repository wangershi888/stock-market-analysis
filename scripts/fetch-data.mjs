// 数据构建脚本：生成 src/data/stocks.json（A股 + 港股，申万一级/二级行业，AH 两地标记，拼音检索字段）
//
// 数据源（均优先读取 scripts/cache 下的缓存，缓存缺失时才联网抓取）：
//   1. 新浪财经 A 股实时列表（当前上市 A 股，含北交所）        Market_Center.getHQNodeData?node=hs_a
//   2. 东方财富 A 股列表（申万二级行业字段 f100）              push2 clist/get
//   3. 新浪财经 港股列表（当前在港上市标的）                    Market_Center.getHKStockData?node=qbgg_hk
//   4. 东方财富 港股 F10 公司档案（行业四级分类 INDUSTRY_TYPE） datacenter RPT_HKF10_INFO_ORGPROFILE
//
// 用法：node scripts/fetch-data.mjs          （有缓存直接生成）
//       node scripts/fetch-data.mjs --refresh（忽略缓存重新抓取）

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pinyin } from "pinyin-pro";
import { SW_L1, L2_TO_L1 } from "./sw-mapping.mjs";
import { HK_L4_MAP, HK_CODE_OVERRIDES, HK_NAME_RULES, HK_CATEGORY_RULES } from "./hk-mapping.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CACHE = path.join(__dirname, "cache");
const OUT = path.join(ROOT, "src", "data", "stocks.json");
const REFRESH = process.argv.includes("--refresh");
fs.mkdirSync(CACHE, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
};

function readCache(name) {
  if (REFRESH) return null;
  const f = path.join(CACHE, name);
  if (!fs.existsSync(f)) return null;
  return JSON.parse(fs.readFileSync(f, "utf8"));
}
function writeCache(name, data) {
  fs.writeFileSync(path.join(CACHE, name), JSON.stringify(data));
}

async function fetchJson(url, headers = {}, tries = 5) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      lastErr = e;
      await sleep(1000 * (i + 1));
    }
  }
  throw lastErr;
}

// ---------- 1. 抓取函数 ----------

async function fetchSinaA() {
  const all = [];
  for (let page = 1; page < 150; page++) {
    const url = `https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?page=${page}&num=100&sort=symbol&asc=1&node=hs_a`;
    const j = await fetchJson(url, { Referer: "https://finance.sina.com.cn/" });
    if (!Array.isArray(j) || j.length === 0) break;
    all.push(...j);
    if (j.length < 100) break;
    await sleep(120);
  }
  return all.map((s) => ({ symbol: s.symbol, code: s.code, name: s.name }));
}

async function fetchEastmoneyA() {
  const all = [];
  const fsParam = "m:0+t:6,m:0+t:80,m:1+t:2,m:1+t:23,m:0+t:81+s:2048";
  for (let page = 1; page < 100; page++) {
    const u = new URL("https://push2.eastmoney.com/api/qt/clist/get");
    const q = {
      pn: page, pz: 100, po: 1, np: 1, fltt: 2, invt: 2, fid: "f12",
      fs: fsParam, fields: "f12,f13,f14,f100",
    };
    Object.entries(q).forEach(([k, v]) => u.searchParams.set(k, String(v)));
    const j = await fetchJson(u.toString(), { Referer: "https://quote.eastmoney.com/" }, 3);
    const diff = j?.data?.diff;
    if (!Array.isArray(diff) || diff.length === 0) break;
    all.push(...diff.map((s) => ({ f12: s.f12, f13: s.f13, f14: s.f14, f100: s.f100 })));
    if (all.length >= j.data.total) break;
    await sleep(600); // 东财 push2 限流严格
  }
  return all;
}

async function fetchSinaHK() {
  const map = new Map();
  for (let page = 1; page < 120; page++) {
    const url = `https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHKStockData?page=${page}&num=100&sort=symbol&asc=1&node=qbgg_hk`;
    const j = await fetchJson(url, { Referer: "https://stock.finance.sina.com.cn/" });
    if (!Array.isArray(j) || j.length === 0) break;
    for (const s of j) map.set(s.symbol, { symbol: s.symbol, name: s.name });
    await sleep(100);
  }
  return [...map.values()];
}

async function fetchHKF10() {
  const base = "https://datacenter.eastmoney.com/securities/api/data/v1/get";
  const cols = "SECUCODE,SECURITY_CODE,SECURITY_NAME_ABBR,BELONG_INDUSTRY,BELONG_MARKET,LISTING_DATE,ORG_NAME,INDUSTRY_TYPE";
  const getPage = async (page) => {
    const u = new URL(base);
    const q = {
      reportName: "RPT_HKF10_INFO_ORGPROFILE", columns: cols,
      pageNumber: page, pageSize: 500, sortColumns: "SECURITY_CODE", sortTypes: 1,
    };
    Object.entries(q).forEach(([k, v]) => u.searchParams.set(k, String(v)));
    const j = await fetchJson(u.toString(), { Referer: "https://emweb.securities.eastmoney.com/" });
    if (!j.success || !j.result) throw new Error("HK F10 返回异常: " + j.message);
    return j.result;
  };
  const first = await getPage(1);
  const all = [...first.data];
  for (let p = 2; p <= first.pages; p++) {
    const r = await getPage(p);
    all.push(...r.data);
    await sleep(250);
  }
  return all;
}

// ---------- 2. 工具：名称规范化 / 拼音 ----------

/** 匹配用规范化：全角转半角、去空白、转大写、去掉 -W/-SW/-U 等后缀、去掉“股份”后缀 */
function matchKey(name) {
  let s = name.normalize("NFKC").toUpperCase().replace(/\s+/g, "");
  s = s.replace(/-(SW|W|S|B|U|UW|WD|WR)$/i, "");
  s = s.replace(/(股份|有限公司)$/, "");
  return s;
}

function displayName(name) {
  return name.normalize("NFKC").replace(/\s+/g, "").trim();
}

function pinyinFields(name) {
  const clean = name.normalize("NFKC").replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, "");
  const initials = pinyin(clean, { pattern: "first", toneType: "none", type: "array" })
    .join("").toLowerCase().replace(/[^a-z0-9]/g, "");
  const full = pinyin(clean, { toneType: "none", type: "array" })
    .join("").toLowerCase().replace(/[^a-z0-9]/g, "");
  return [initials, full];
}

// ---------- 3. AH 两地上市配对（名称匹配 + 别名 + 排除） ----------

// A 股简称与 H 股简称不同名的同一家公司（键为 A 股简称，值为 H 股简称）
const AH_ALIASES = {
  "中国海油": "中国海洋石油",
  "中国石化": "中国石油化工股份",
  "中国能建": "中国能源建设",
  "中国交建": "中国交通建设",
  "中国东航": "中国东方航空股份",
  "南方航空": "中国南方航空股份",
  "万科A": "万科企业",
  "康希诺": "康希诺生物",
  "昊海生科": "昊海生物科技",
  "丽珠集团": "丽珠医药",
  "新华制药": "山东新华制药股份",
  "中原证券": "中州证券",
  "复旦微电": "上海复旦",
  "华新水泥": "华新建材",
  "长飞光纤": "长飞光纤光缆",
  "华能国际": "华能国际电力股份",
  "华电国际": "华电国际电力股份",
  "中国广核": "中广核电力",
  "新天绿能": "新天绿色能源",
  "宁沪高速": "江苏宁沪高速公路",
  "皖通高速": "安徽皖通高速公路",
  "四川成渝": "四川成渝高速公路",
  "深高速": "深圳高速公路股份",
  "广深铁路": "广深铁路股份",
  "创业环保": "天津创业环保股份",
  "绿色动力": "绿色动力环保",
  "马钢股份": "马鞍山钢铁股份",
  "重庆钢铁": "重庆钢铁股份",
  "福莱特": "福莱特玻璃",
  "中国人保": "中国人民保险集团",
  "渝农商行": "重庆农村商业银行",
  "中信建投": "中信建投证券",
  "光大银行": "中国光大银行",
};

// 同名但并非同一上市主体的组合：[A代码, H代码]
const AH_EXCLUDE = new Set([
  "000951|03808", // 中国重汽：A 为济南卡车，H 为中国重汽(香港)
  "000831|00769", // 中国稀土：A 为中国稀土集团，H 为另一家港股公司
]);

// 行情源在除权除息日会给股票简称加 XD/XR/DR 前缀并截断为 4 字（如 "XD贵州茅"），此处还原为标准简称
const A_NAME_FIXES = {
  "600519": "贵州茅台",
  "600132": "重庆啤酒",
  "603508": "思维列控",
  "920122": "中纺标",
  "920571": "国航远洋",
};

function cleanStockName(code, rawName) {
  const name = displayName(rawName);
  if (!/^(XD|XR|DR)/.test(name)) return name;
  return A_NAME_FIXES[code] ?? name.replace(/^(XD|XR|DR)/, "");
}

// ---------- 4. 主流程 ----------

async function main() {
  // 4.1 A 股：新浪当前上市列表 + 东财申万行业
  let sinaA = readCache("a-sina.json");
  if (!sinaA) {
    console.log("抓取 新浪 A 股列表 ...");
    sinaA = await fetchSinaA();
    writeCache("a-sina.json", sinaA);
  }
  let emA = readCache("a-raw.json");
  if (!emA) {
    console.log("抓取 东方财富 A 股行业列表 ...");
    emA = await fetchEastmoneyA();
    writeCache("a-raw.json", emA);
  }
  const emByCode = new Map(emA.map((s) => [String(s.f12), s]));
  const sinaCodeSet = new Set(sinaA.map((s) => s.code));
  const delistedName = /退市|退$|定转|^PT|^S\*ST|^SST|^SST/;

  const aStocks = [];
  for (const s of sinaA) {
    const em = emByCode.get(s.code);
    const l2 = em?.f100;
    if (!l2 || l2 === "-" || !L2_TO_L1[l2]) continue;
    const prefix = s.symbol.slice(0, 2);
    const exchange = prefix === "sh" ? "SH" : prefix === "sz" ? "SZ" : "BJ";
    aStocks.push({
      code: s.code, name: cleanStockName(s.code, s.name), market: "A", exchange,
      l1: L2_TO_L1[l2], l2, ah: "",
    });
  }
  // 东财有申万分类、但新浪 hs_a 未收录的少数在册标的（如 CDR、新上市）
  for (const em of emA) {
    const code = String(em.f12);
    if (sinaCodeSet.has(code)) continue;
    const l2 = em.f100;
    if (!l2 || l2 === "-" || !L2_TO_L1[l2]) continue;
    if (delistedName.test(em.f14)) continue;
    const exchange = code.startsWith("6") ? "SH" : /^(0|3)/.test(code) ? "SZ" : "BJ";
    aStocks.push({
      code, name: cleanStockName(code, em.f14), market: "A", exchange,
      l1: L2_TO_L1[l2], l2, ah: "",
    });
  }

  // 4.2 港股：新浪当前在港列表（剔除人民币柜台 8xxxx）+ F10 行业
  let sinaHK = readCache("hk-sina.json");
  if (!sinaHK) {
    console.log("抓取 新浪 港股列表 ...");
    sinaHK = await fetchSinaHK();
    writeCache("hk-sina.json", sinaHK);
  }
  let f10 = readCache("hk-f10.json");
  if (!f10) {
    console.log("抓取 东方财富 港股 F10 档案 ...");
    f10 = await fetchHKF10();
    writeCache("hk-f10.json", f10);
  }
  const f10ByCode = new Map(f10.map((s) => [s.SECURITY_CODE, s]));

  sinaHK = sinaHK.filter((s) => !s.symbol.startsWith("8")); // 人民币双柜台
  // 港股简称优先使用东财 F10 的中文简称（新浪个别标的只有英文简称，如 06886 HTSC -> 华泰证券）
  for (const s of sinaHK) {
    const f = f10ByCode.get(s.symbol);
    if (f?.SECURITY_NAME_ABBR) s.name = f.SECURITY_NAME_ABBR;
  }

  // 4.3 AH 配对
  const aByKey = new Map();
  for (const s of aStocks) {
    const k = matchKey(s.name);
    // 同名 A 股优先取无后缀的主板/主板公司（如“万科A”的 key 是“万科A”，不会冲突）
    if (!aByKey.has(k)) aByKey.set(k, []);
    aByKey.get(k).push(s);
  }
  const hkByKey = new Map();
  for (const s of sinaHK) {
    const k = matchKey(s.name);
    if (!hkByKey.has(k)) hkByKey.set(k, []);
    hkByKey.get(k).push(s);
  }
  const aliasKey = new Map(Object.entries(AH_ALIASES).map(([a, h]) => [matchKey(a), matchKey(h)]));

  const ahPairs = [];
  const usedH = new Set();
  // 先处理别名映射，再处理同名精确匹配
  for (const [ak, aList] of aByKey) {
    const hk = aliasKey.get(ak);
    if (!hk) continue;
    const hList = hkByKey.get(hk) || [];
    for (const a of aList) {
      const h = hList.find((x) => !usedH.has(x.symbol));
      if (h) { ahPairs.push([a, h]); usedH.add(h.symbol); }
    }
  }
  for (const [ak, aList] of aByKey) {
    if (aliasKey.has(ak)) continue;
    const hList = hkByKey.get(ak) || [];
    for (const a of aList) {
      if (a.ah) continue;
      const h = hList.find((x) => !usedH.has(x.symbol) && !AH_EXCLUDE.has(`${a.code}|${x.symbol}`));
      if (h) { ahPairs.push([a, h]); usedH.add(h.symbol); }
    }
  }

  // 4.4 构建港股标的（AH 沿用 A 股行业；其余按 F10 行业映射）
  const hkStocks = [];
  const unmapped = [];
  for (const s of sinaHK) {
    const f = f10ByCode.get(s.symbol);
    const raw = f?.INDUSTRY_TYPE || "";
    const l4 = raw.split("-").pop();
    const name = displayName(s.name);
    let l1 = null, l2 = null;
    let override = HK_CODE_OVERRIDES[s.symbol];
    if (!override) {
      for (const [re, target] of HK_NAME_RULES) {
        if (re.test(name)) { override = target; break; }
      }
    }
    if (!override) {
      for (const rule of HK_CATEGORY_RULES) {
        if (raw.startsWith(rule.categoryPrefix) && rule.re.test(name)) { override = rule.target; break; }
      }
    }
    if (override) {
      [l1, l2] = override;
    } else if (HK_L4_MAP[l4]) {
      [l1, l2] = HK_L4_MAP[l4];
    } else {
      unmapped.push(`${s.symbol} ${name} <- ${raw || "(空)"}`);
      [l1, l2] = ["综合", "综合Ⅱ"];
    }
    if (!L2_TO_L1[l2] || L2_TO_L1[l2] !== l1) {
      throw new Error(`港股映射非法: ${s.symbol} ${name} -> ${l1}/${l2}`);
    }
    hkStocks.push({ code: s.symbol, name, market: "H", exchange: "HK", l1, l2, ah: "" });
  }

  // 4.5 写入 AH 关联（港股行业以 A 股为准，保证同一公司口径一致）
  const aByCode = new Map(aStocks.map((s) => [s.code, s]));
  const hkByCode = new Map(hkStocks.map((s) => [s.code, s]));
  for (const [a, hRaw] of ahPairs) {
    const h = hkByCode.get(hRaw.symbol);
    const aReal = aByCode.get(a.code);
    if (!h || !aReal) continue;
    aReal.ah = h.code;
    h.ah = aReal.code;
    h.l1 = aReal.l1;
    h.l2 = aReal.l2;
  }

  // 4.6 输出 stocks.json（紧凑元组格式）
  const l1Index = new Map(SW_L1.map((n, i) => [n, i]));
  const l2List = Object.keys(L2_TO_L1);
  const l2Index = new Map(l2List.map((n, i) => [n, i]));
  const all = [...aStocks, ...hkStocks].sort((x, y) =>
    x.market === y.market ? x.code.localeCompare(y.code) : x.market < y.market ? -1 : 1
  );
  const [pyI, pyF] = [[], []];
  const stocks = all.map((s) => {
    const [pyInit, pyFull] = pinyinFields(s.name);
    pyI.push(pyInit); pyF.push(pyFull);
    return [s.code, s.name, s.market, s.exchange, l1Index.get(s.l1), l2Index.get(s.l2), s.ah, pyInit, pyFull];
  });

  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const out = {
    updatedAt: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    source: "新浪财经（A/港股当前上市清单）+ 东方财富（A 股申万二级行业、港股 F10 行业档案）",
    l1: SW_L1,
    l2: l2List.map((n) => [n, l1Index.get(L2_TO_L1[n])]),
    stocks,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));

  // 4.7 报告
  console.log("\n=== 数据构建完成 ===");
  console.log(`A 股: ${aStocks.length} 只（新浪当前上市 ${sinaA.length} + 补充 ${aStocks.length - sinaA.length}）`);
  console.log(`港股: ${hkStocks.length} 只（剔除人民币柜台后）`);
  console.log(`AH 两地上市: ${ahPairs.length} 对`);
  console.log(`申万一级: ${SW_L1.length} 个, 二级: ${l2List.length} 个`);
  if (unmapped.length) {
    console.log(`\n[警告] ${unmapped.length} 只港股未映射，暂归入 综合/综合Ⅱ：`);
    console.log(unmapped.join("\n"));
  }
  const aCnt = aStocks.length, hCnt = hkStocks.length;
  console.log(`合计标的: ${aCnt + hCnt}，输出文件: ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
  if (process.argv.includes("--list-ah")) {
    console.log("\nAH 配对清单：");
    for (const [a, h] of ahPairs.sort((x, y) => x[0].code.localeCompare(y[0].code))) {
      console.log(`${a.code} ${a.name}  <->  ${h.symbol} ${h.name}`);
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
