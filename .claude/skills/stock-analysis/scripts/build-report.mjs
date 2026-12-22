// 标的深度分析 · 报告生成脚本
// 用法: node .claude/skills/stock-analysis/scripts/build-report.mjs <code> [--analysis path] [--out path] [--no-pdf]
//
// 流程：读取 reports/<code>/data.json + analysis.json → 生成 6 页 A4 HTML（内联 SVG 复合图表）
//       → Chrome/Edge 无头打印 PDF 到 public/reports/<code>.pdf → 更新 src/data/reports.json

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../../..");

// ---------- 调色板（参考 dataviz 默认调色板） ----------
const C = {
  blue: "#257de0", orange: "#f47230", aqua: "#00b894", yellow: "#f2a600",
  magenta: "#ee7fac", green: "#008a17", violet: "#6a4ce2", red: "#ec4647",
  ink: "#191919", ink2: "#5b6472", ink3: "#8a92a0", grid: "#e7e7e7", axis: "#c2c2c2",
  blueLight: "#e8f1fd", blueMid: "#9dc8f7", amberBg: "#fffaf0", amberLine: "#ecd9a8", amberText: "#8a5a00",
};

// ---------- 工具 ----------
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n1 = (v) => (v == null || !Number.isFinite(v) ? "—" : (Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-US") : v.toFixed(1)));
const signed = (v, d = 1) => (v == null || !Number.isFinite(v) ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(d)}%`);
const toYi = (v) => (v == null ? null : v / 1e8);
const fmtYi = (v, d) => (v == null || !Number.isFinite(v) ? "—" : `${(v / 1e8).toLocaleString("en-US", { maximumFractionDigits: d ?? (Math.abs(v) >= 1e11 ? 0 : 1), minimumFractionDigits: d ?? 0 })} 亿`);
const fmtMoney = (v) => {
  if (v == null || !Number.isFinite(v)) return "—";
  if (Math.abs(v) >= 1e12) return `${(v / 1e12).toFixed(2)} 万亿`;
  return `${(v / 1e8).toLocaleString("en-US", { maximumFractionDigits: Math.abs(v) >= 1e11 ? 0 : 1 })} 亿`;
};
const fmtDate = (d) => (d ? String(d).slice(0, 10) : "—");
const shortQ = (period) => period.replace(/^20/, "");

function niceScale(minV, maxV, ticks = 4) {
  if (!Number.isFinite(minV) || !Number.isFinite(maxV)) { minV = 0; maxV = 1; }
  if (minV === maxV) { maxV = minV + 1; minV = Math.min(0, minV); }
  const span = maxV - minV || 1;
  const rawStep = span / ticks;
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const norm = rawStep / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  return { lo: Math.floor(minV / step) * step, hi: Math.ceil(maxV / step) * step, step };
}

const legendHtml = (items) => `<div class="legend">${items.map((it) => `<span class="lg"><span class="sw" style="background:${it.color}"></span>${esc(it.name)}</span>`).join("")}</div>`;

// ---------- SVG 图表 ----------

/** 复合图：柱状（主序列）+ 折线（次序列），同一 Y 轴（同单位） */
function comboBarLine({ width = 700, height = 250, labels, bars, line, unit = "亿元", tickEvery = 2, fmt = (v) => Math.round(v) }) {
  const L = 46, R = 12, T = 14, B = 30;
  const x0 = L, x1 = width - R, y0 = T, y1 = height - B;
  const vals = [...bars.values, ...line.values].filter((v) => v != null);
  const max = Math.max(...vals, 1);
  const min = Math.min(0, ...vals);
  const { lo, hi, step } = niceScale(min, max, 4);
  const y = (v) => y1 - ((v - lo) / (hi - lo || 1)) * (y1 - y0);
  const yZero = y(0);
  const n = labels.length;
  const bandW = (x1 - x0) / n;
  const cx = (i) => x0 + bandW * (i + 0.5);
  const barW = Math.min(22, bandW * 0.56);
  let s = `<svg viewBox="0 0 ${width} ${height}" class="chart" role="img">`;
  s += `<text x="${x0}" y="10" class="ax-unit">单位：${unit}</text>`;
  for (let v = lo; v <= hi + 1e-9; v += step) {
    const isZero = Math.abs(v) < 1e-9;
    s += `<line x1="${x0}" y1="${y(v)}" x2="${x1}" y2="${y(v)}" stroke="${isZero ? C.axis : C.grid}" stroke-width="${isZero ? 1.2 : 1}"/>`;
    s += `<text x="${x0 - 6}" y="${y(v) + 3.5}" text-anchor="end" class="tick">${fmt(v)}</text>`;
  }
  bars.values.forEach((v, i) => {
    if (v == null) return;
    const yy = y(v);
    const top = Math.min(yy, yZero), h = Math.max(0.5, Math.abs(yZero - yy));
    s += `<rect x="${cx(i) - barW / 2}" y="${top}" width="${barW}" height="${h}" rx="2" fill="${bars.color}"/>`;
  });
  const pts = line.values.map((v, i) => (v == null ? null : [cx(i), y(v)]));
  let dPath = "", pen = false;
  for (const p of pts) {
    if (!p) { pen = false; continue; }
    dPath += `${pen ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)} `;
    pen = true;
  }
  s += `<path d="${dPath}" fill="none" stroke="${line.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  pts.forEach((p) => { if (p) s += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.4" fill="${line.color}" stroke="#fff" stroke-width="1"/>`; });
  labels.forEach((lb, i) => {
    if (i % tickEvery !== 0 && i !== n - 1) return;
    s += `<text x="${cx(i)}" y="${y1 + 15}" text-anchor="middle" class="tick">${esc(lb)}</text>`;
  });
  // 直接标注最新值（柱顶内白色标注，避免与折线末端标签重叠）
  const lastBar = [...bars.values].map((v, i) => [v, i]).filter((x) => x[0] != null).pop();
  if (lastBar) {
    const yy = y(lastBar[0]);
    if (Math.abs(yZero - yy) > 24) s += `<text x="${cx(lastBar[1])}" y="${Math.min(yy, yZero) + 13}" text-anchor="middle" class="dlabel" style="fill:#fff">${fmt(lastBar[0])}</text>`;
    else if (lastBar[0] >= 0) s += `<text x="${cx(lastBar[1])}" y="${yy - 5}" text-anchor="middle" class="dlabel">${fmt(lastBar[0])}</text>`;
    else s += `<text x="${cx(lastBar[1])}" y="${yy + 12}" text-anchor="middle" class="dlabel">${fmt(lastBar[0])}</text>`;
  }
  const lastLine = [...line.values].map((v, i) => [v, i]).filter((x) => x[0] != null).pop();
  if (lastLine) {
    const [v, i] = lastLine; const px = cx(i), py = y(v);
    const anchor = px > x1 - 34 ? "end" : "start", dx = px > x1 - 34 ? -6 : 6;
    s += `<text x="${px + dx}" y="${py - 7}" text-anchor="${anchor}" class="dlabel" style="fill:${line.color}">${fmt(v)}</text>`;
  }
  s += `</svg>`;
  return s;
}

/** 多折线图（可能含负值） */
function multiLine({ width = 700, height = 200, labels, series, unit = "%", tickEvery = 2, fmt = (v) => `${v.toFixed(0)}` }) {
  const L = 44, R = 46, T = 12, B = 28;
  const x0 = L, x1 = width - R, y0 = T, y1 = height - B;
  const all = series.flatMap((s) => s.values).filter((v) => v != null);
  const min = Math.min(0, ...all), max = Math.max(0, ...all);
  const { lo, hi, step } = niceScale(min, max, 4);
  const y = (v) => y1 - ((v - lo) / (hi - lo || 1)) * (y1 - y0);
  const n = labels.length;
  const bandW = (x1 - x0) / n;
  const cx = (i) => x0 + bandW * (i + 0.5);
  let s = `<svg viewBox="0 0 ${width} ${height}" class="chart" role="img">`;
  s += `<text x="${x0}" y="10" class="ax-unit">单位：${unit}</text>`;
  for (let v = lo; v <= hi + 1e-9; v += step) {
    const isZero = Math.abs(v) < 1e-9;
    s += `<line x1="${x0}" y1="${y(v)}" x2="${x1}" y2="${y(v)}" stroke="${isZero ? C.axis : C.grid}" stroke-width="${isZero ? 1.2 : 1}"/>`;
    s += `<text x="${x0 - 6}" y="${y(v) + 3.5}" text-anchor="end" class="tick">${fmt(v)}</text>`;
  }
  const ends = [];
  series.forEach((se) => {
    let d = "", pen = false;
    const pts = se.values.map((v, i) => (v == null ? null : [cx(i), y(v)]));
    for (const p of pts) {
      if (!p) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)} `; pen = true;
    }
    s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    pts.forEach((p) => { if (p) s += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.2" fill="${se.color}" stroke="#fff" stroke-width="1"/>`; });
    const last = [...se.values].map((v, i) => [v, i]).filter((x) => x[0] != null).pop();
    if (last) ends.push({ x: cx(last[1]), y: y(last[0]), v: last[0], color: se.color });
  });
  // 末端直接标注，错开避免重叠
  ends.sort((a, b) => a.y - b.y);
  ends.forEach((e, i) => {
    const dy = i === 0 ? -5 : 10;
    s += `<text x="${e.x + 6}" y="${e.y + dy}" class="dlabel" style="fill:${e.color}">${signed(e.v)}</text>`;
  });
  labels.forEach((lb, i) => {
    if (i % tickEvery !== 0 && i !== n - 1) return;
    s += `<text x="${cx(i)}" y="${y1 + 15}" text-anchor="middle" class="tick">${esc(lb)}</text>`;
  });
  s += `</svg>`;
  return s;
}

/** 横向条形图（名义分类，单一色相） */
function hbar({ width = 700, items, color = C.blue, rowH = 30, labelW = 118, valueW = 118, fmtValue }) {
  const n = items.length;
  const height = n * rowH + 4;
  const plotX = labelW, plotW = width - labelW - valueW;
  const max = Math.max(...items.map((x) => x.value), 1);
  let s = `<svg viewBox="0 0 ${width} ${height}" class="chart" role="img">`;
  items.forEach((it, i) => {
    const cy = i * rowH + rowH / 2;
    const bw = Math.max(2, (it.value / max) * plotW);
    s += `<text x="${labelW - 8}" y="${cy + 4}" text-anchor="end" class="hlabel">${esc(it.label)}</text>`;
    s += `<rect x="${plotX}" y="${cy - 7}" width="${plotW}" height="14" rx="3" fill="#f1f3f6"/>`;
    s += `<rect x="${plotX}" y="${cy - 7}" width="${bw}" height="14" rx="3" fill="${color}"/>`;
    const txt = fmtValue ? fmtValue(it) : `${(it.value / 1e8).toFixed(1)} 亿 · ${it.share.toFixed(1)}%`;
    s += `<text x="${width - 2}" y="${cy + 4}" text-anchor="end" class="hvalue">${esc(txt)}</text>`;
  });
  s += `</svg>`;
  return s;
}

/** 100% 堆叠横向条形图（收入结构趋势） */
function stacked100({ width = 700, rows, seriesNames, colors, rowH = 26 }) {
  const labelW = 50;
  const plotX = labelW, plotW = width - labelW - 10;
  const height = rows.length * rowH + 6;
  const barH = 16;
  let s = `<svg viewBox="0 0 ${width} ${height}" class="chart" role="img">`;
  rows.forEach((r, ri) => {
    const y = ri * rowH + 4;
    s += `<text x="${labelW - 8}" y="${y + barH - 3}" text-anchor="end" class="tick">${esc(r.label)}</text>`;
    let x = plotX;
    seriesNames.forEach((name, si) => {
      const v = r.parts[name] ?? 0;
      if (v <= 0) return;
      const w = (v / 100) * plotW;
      s += `<rect x="${x.toFixed(1)}" y="${y}" width="${Math.max(1, w - 2).toFixed(1)}" height="${barH}" rx="2" fill="${colors[si % colors.length]}"/>`;
      if (w >= 34) {
        const dark = colors[si % colors.length] === C.yellow;
        s += `<text x="${(x + (w - 2) / 2).toFixed(1)}" y="${y + barH - 4}" text-anchor="middle" class="seg" style="fill:${dark ? "#0b0b0b" : "#ffffff"}">${v.toFixed(1)}%</text>`;
      }
      x += w;
    });
  });
  s += `</svg>`;
  return s;
}

/** 小多图（迷你折线） */
function miniLine({ width = 218, height = 112, values, labels, color = C.blue, fmt = (v) => v.toFixed(1) }) {
  const L = 34, R = 28, T = 10, B = 18;
  const x0 = L, x1 = width - R, y0 = T, y1 = height - B;
  const vals = values.filter((v) => v != null);
  if (!vals.length) return "";
  const min = Math.min(...vals), max = Math.max(...vals);
  const pad = (max - min) * 0.18 || Math.abs(max) * 0.05 || 1;
  const { lo, hi } = niceScale(min - pad, max + pad, 2);
  const y = (v) => y1 - ((v - lo) / (hi - lo || 1)) * (y1 - y0);
  const n = values.length;
  const cx = (i) => x0 + (n === 1 ? 0.5 : i / (n - 1)) * (x1 - x0);
  let s = `<svg viewBox="0 0 ${width} ${height}" class="chart" role="img">`;
  [lo, (lo + hi) / 2, hi].forEach((v, i) => {
    s += `<line x1="${x0}" y1="${y(v)}" x2="${x1}" y2="${y(v)}" stroke="${i === 0 ? C.axis : C.grid}" stroke-width="1"/>`;
    if (i !== 1) s += `<text x="${x0 - 4}" y="${y(v) + 3}" text-anchor="end" class="tick" style="font-size:8.5px">${fmt(v)}</text>`;
  });
  let d = "", pen = false, lastP = null;
  values.forEach((v, i) => {
    if (v == null) { pen = false; return; }
    const px = cx(i), py = y(v);
    d += `${pen ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)} `; pen = true; lastP = { x: px, y: py, v };
  });
  s += `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>`;
  if (lastP) {
    s += `<circle cx="${lastP.x.toFixed(1)}" cy="${lastP.y.toFixed(1)}" r="2.6" fill="${color}" stroke="#fff" stroke-width="1"/>`;
    // 末端靠近右边界时把标注放到点的上方，避免被画布裁剪
    const nearRight = lastP.x > x1 - 22;
    const lx = nearRight ? lastP.x + 2 : lastP.x + 5;
    const ly = nearRight ? Math.max(y0 + 4, lastP.y - 6) : lastP.y + 3;
    s += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" ${nearRight ? 'text-anchor="end"' : ""} class="dlabel" style="fill:${color};font-size:10px">${fmt(lastP.v)}</text>`;
  }
  if (labels?.length) {
    s += `<text x="${x0}" y="${height - 4}" class="tick" style="font-size:8.5px">${esc(labels[0])}</text>`;
    s += `<text x="${x1}" y="${height - 4}" text-anchor="end" class="tick" style="font-size:8.5px">${esc(labels[labels.length - 1])}</text>`;
  }
  s += `</svg>`;
  return s;
}

/** 估值历史区间带图（PE/PB 5 年走势 + 分位线 + 当前值） */
function bandChart({ width = 700, height = 176, points, stats, current, unitLabel, fmt }) {
  const L = 44, R = 64, T = 12, B = 24;
  const x0 = L, x1 = width - R, y0 = T, y1 = height - B;
  const vals = points.map((p) => p.v).filter((v) => v != null);
  const all = [...vals, stats.p25, stats.p75, current.v].filter((v) => v != null);
  const { lo, hi, step } = niceScale(Math.min(...all) * 0.96, Math.max(...all) * 1.04, 4);
  const y = (v) => y1 - ((v - lo) / (hi - lo || 1)) * (y1 - y0);
  const n = points.length;
  const cx = (i) => x0 + (n === 1 ? 0.5 : i / (n - 1)) * (x1 - x0);
  let s = `<svg viewBox="0 0 ${width} ${height}" class="chart" role="img">`;
  s += `<text x="${x0}" y="10" class="ax-unit">${esc(unitLabel)}</text>`;
  for (let v = lo; v <= hi + 1e-9; v += step) {
    s += `<line x1="${x0}" y1="${y(v)}" x2="${x1}" y2="${y(v)}" stroke="${C.grid}" stroke-width="1"/>`;
    s += `<text x="${x0 - 6}" y="${y(v) + 3.5}" text-anchor="end" class="tick">${fmt(v)}</text>`;
  }
  // 年份刻度（只给跨年位置打标，跳过不足 6 个点的首年，避免标签重叠）
  const years = [...new Set(points.map((p) => p.date.slice(0, 4)))];
  years.forEach((yr) => {
    const idx = points.findIndex((p) => p.date.startsWith(yr));
    const count = points.filter((p) => p.date.startsWith(yr)).length;
    if (idx > 0 && count >= 3) {
      s += `<line x1="${cx(idx)}" y1="${y0}" x2="${cx(idx)}" y2="${y1}" stroke="${C.grid}" stroke-width="1" stroke-dasharray="2 3"/>`;
      s += `<text x="${cx(idx) + 3}" y="${y1 + 13}" text-anchor="start" class="tick">${yr.slice(2)}</text>`;
    }
  });
  // 分位参考线（右侧标签相互距离过近时只标注中位数，其余在下方统计行给出）
  const yMed = stats.median != null ? y(stats.median) : null;
  const refs = [
    { v: stats.p75, label: `75% ${fmt(stats.p75)}`, color: C.ink3 },
    { v: stats.median, label: `中位 ${fmt(stats.median)}`, color: C.ink2 },
    { v: stats.p25, label: `25% ${fmt(stats.p25)}`, color: C.ink3 },
  ];
  refs.forEach((r) => {
    if (r.v == null) return;
    s += `<line x1="${x0}" y1="${y(r.v)}" x2="${x1}" y2="${y(r.v)}" stroke="${r.color}" stroke-width="1" stroke-dasharray="4 4" opacity="0.75"/>`;
    if (r.label.startsWith("中位") || yMed == null || Math.abs(y(r.v) - yMed) >= 12) {
      s += `<text x="${x1 + 4}" y="${y(r.v) + 3.5}" class="tick">${r.label}</text>`;
    }
  });
  // 走势线
  let d = "", pen = false;
  points.forEach((p, i) => {
    if (p.v == null) { pen = false; return; }
    d += `${pen ? "L" : "M"}${cx(i).toFixed(1)} ${y(p.v).toFixed(1)} `; pen = true;
  });
  s += `<path d="${d}" fill="none" stroke="${C.blue}" stroke-width="1.8" stroke-linejoin="round"/>`;
  // 当前点（当前值缺失，如 TTM 亏损导致 PE 不适用时，不绘制当前标记）
  const lastIdx = [...points.keys()].filter((i) => points[i].v != null).pop();
  if (lastIdx != null && current.v != null) {
    const px = cx(lastIdx), py = y(points[lastIdx].v);
    s += `<circle cx="${px}" cy="${py}" r="4" fill="${C.orange}" stroke="#fff" stroke-width="1.4"/>`;
    const labelY = py < y0 + 20 ? py + 16 : py - 8;
    s += `<text x="${px - 8}" y="${labelY}" text-anchor="end" class="dlabel" style="fill:${C.orange}">当前 ${fmt(current.v)}（${current.percentile?.toFixed(0) ?? "—"}% 分位）</text>`;
  }
  s += `</svg>`;
  return s;
}

/** 目标价位区间条 */
function targetBar({ width = 700, height = 92, low, mid, high, price }) {
  const L = 24, R = 24, trackH = 12;
  const trackY = Math.round(height * 0.52);
  const minV = Math.min(low, price) * 0.95, maxV = Math.max(high, price) * 1.05;
  const x = (v) => L + ((v - minV) / (maxV - minV)) * (width - L - R);
  let s = `<svg viewBox="0 0 ${width} ${height}" class="chart" role="img">`;
  s += `<rect x="${x(low)}" y="${trackY}" width="${x(high) - x(low)}" height="${trackH}" rx="6" fill="${C.blueLight}"/>`;
  s += `<rect x="${x(low)}" y="${trackY}" width="${Math.max(2, x(mid) - x(low))}" height="${trackH}" rx="6" fill="${C.blueMid}"/>`;
  const marks = [
    { v: low, label: "保守", sub: low.toFixed(1), color: C.blue },
    { v: mid, label: "基准", sub: mid.toFixed(1), color: C.blue },
    { v: high, label: "乐观", sub: high.toFixed(1), color: C.blue },
  ];
  let prevLabelPx = -Infinity;
  marks.forEach((m) => {
    const px = x(m.v);
    s += `<line x1="${px}" y1="${trackY - 6}" x2="${px}" y2="${trackY + trackH + 6}" stroke="${m.color}" stroke-width="2"/>`;
    // 目标区间较窄时标签可能相互重叠：与上一个标签间距不足时上移一行
    const labelY = px - prevLabelPx < 46 ? trackY - 24 : trackY - 12;
    prevLabelPx = px;
    s += `<text x="${px}" y="${labelY}" text-anchor="middle" class="dlabel" style="fill:${C.ink}">${m.label} ${m.sub}</text>`;
  });
  // 现价标记
  const px = x(price);
  s += `<circle cx="${px}" cy="${trackY + trackH / 2}" r="7" fill="${C.orange}" stroke="#fff" stroke-width="2"/>`;
  s += `<text x="${px}" y="${height - 8}" text-anchor="middle" class="dlabel" style="fill:${C.orange}">现价 ${price.toFixed(2)}</text>`;
  s += `<line x1="${L}" y1="${height - 26}" x2="${width - R}" y2="${height - 26}" stroke="${C.grid}" stroke-width="1"/>`;
  s += `</svg>`;
  return s;
}

// ---------- 估值方法表 ----------
function computeValuation(data, analysis) {
  const cur = data.valuation.stats.current;
  const methods = (analysis.valuation?.methods ?? []).map((m) => {
    let pLow = null, pMid = null, pHigh = null, paramText = "";
    if (m.metric === "pe" && cur.epsTtm) {
      pLow = cur.epsTtm * m.low; pMid = cur.epsTtm * m.mid; pHigh = cur.epsTtm * m.high;
      paramText = `${m.low}x / ${m.mid}x / ${m.high}x`;
    } else if (m.metric === "pb" && cur.bps) {
      pLow = cur.bps * m.low; pMid = cur.bps * m.mid; pHigh = cur.bps * m.high;
      paramText = `${m.low}x / ${m.mid}x / ${m.high}x`;
    } else if (m.metric === "dividendYield" && cur.ttmDps) {
      pLow = cur.ttmDps / m.low; pMid = cur.ttmDps / m.mid; pHigh = cur.ttmDps / m.high;
      paramText = `${(m.low * 100).toFixed(2)}% / ${(m.mid * 100).toFixed(2)}% / ${(m.high * 100).toFixed(2)}%`;
    }
    return { ...m, pLow, pMid, pHigh, paramText };
  }).filter((m) => m.pMid != null);
  const median = (arr) => {
    const v = arr.filter((x) => x != null).sort((a, b) => a - b);
    if (!v.length) return null;
    const mid = Math.floor(v.length / 2);
    return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
  };
  let target = analysis.valuation?.target;
  if (!target || target.low == null || target.mid == null || target.high == null) {
    target = {
      low: median(methods.map((m) => m.pLow)),
      mid: median(methods.map((m) => m.pMid)),
      high: median(methods.map((m) => m.pHigh)),
    };
  }
  const round1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
  target = { low: round1(target.low), mid: round1(target.mid), high: round1(target.high) };
  if (!(target.low <= target.mid && target.mid <= target.high)) {
    const sorted = [target.low, target.mid, target.high].sort((a, b) => a - b);
    target = { low: sorted[0], mid: sorted[1], high: sorted[2] };
  }
  return { methods, target };
}

// ---------- HTML 页面 ----------

function buildHtml(data, analysis, val) {
  const meta = data.meta, q = data.quote, stats = data.valuation.stats, cur = stats.current;
  const isBank = meta.orgType === "银行";
  const ttm = data.ttm;
  const quarters = data.quarters;
  const qLabels = quarters.map((x) => shortQ(x.period));
  const target = val.target;
  const price = q.price;
  const upsideMid = ((target.mid - price) / price) * 100;
  const rating = analysis.rating ?? { label: "中性", score: "", horizon: "12 个月", thesis: "" };
  const industryL1 = meta.industry.l1, industryL2 = meta.industry.l2;
  const codeTags = [`${meta.code}.${meta.exchange}`, meta.ah ? `HK ${meta.ah.code}` : null].filter(Boolean);

  // ===== 第 1 页：封面与摘要 =====
  const statTiles = [
    { label: "最新价", value: price.toFixed(2), unit: "元", sub: `${q.changePct != null ? signed(q.changePct, 2) : "—"} · ${fmtDate(meta.dataCutoff)}` },
    { label: "总市值", value: fmtMoney(q.totalMarketCap), unit: "", sub: `总股本 ${(q.totalShares / 1e8).toFixed(2)} 亿股` },
    { label: "PE（TTM）", value: cur.peTtm?.toFixed(2) ?? "—", unit: cur.peTtm != null ? "x" : "", sub: cur.peTtm != null ? `5 年分位 ${stats.pePercentileNow?.toFixed(0) ?? "—"}%` : "TTM 归母净利为负" },
    { label: "PB（LF）", value: cur.pb?.toFixed(2) ?? "—", unit: cur.pb != null ? "x" : "", sub: cur.pb != null ? `5 年分位 ${stats.pbPercentileNow?.toFixed(0) ?? "—"}%` : "净资产为负" },
    { label: "股息率（TTM）", value: cur.dividendYield?.toFixed(2) ?? "—", unit: cur.dividendYield != null ? "%" : "", sub: cur.ttmDps ? `每股股利 ${cur.ttmDps.toFixed(3)} 元` : "近 12 个月无分红" },
  ];
  const keyStrip = [
    { label: "TTM 营业收入", value: fmtMoney(ttm.revenue), sub: signed(ttm.revenueYoy, 2) },
    { label: "TTM 归母净利", value: fmtMoney(ttm.netProfit), sub: signed(ttm.netProfitYoy, 2) },
    { label: "年化 ROE", value: ttm.roeAnnualized?.toFixed(2) ?? "—", unit: "%", sub: "最新季报披露" },
    isBank
      ? { label: "净息差", value: quarters.at(-1).nim?.toFixed(2) ?? "—", unit: "%", sub: "最新季度" }
      : { label: "毛利率", value: quarters.at(-1).grossMargin?.toFixed(1) ?? quarters.at(-1).grossMarginCalc?.toFixed(1) ?? "—", unit: "%", sub: "最新季度" },
    isBank
      ? { label: "不良贷款率", value: quarters.at(-1).npl?.toFixed(2) ?? "—", unit: "%", sub: `拨备覆盖率 ${quarters.at(-1).provisionCoverage?.toFixed(0)}%` }
      : { label: "资产负债率", value: data.balance.debtRatio?.toFixed(1) ?? "—", unit: "%", sub: "最新报告期" },
    { label: "收现 / 营收", value: ttm.cashToRevenue ? (ttm.cashToRevenue * 100).toFixed(1) : "—", unit: "%", sub: "TTM 口径" },
  ];

  const page1 = `
  <section class="page cover">
    <div class="topbar">
      <span class="brand"><span class="logo"><i style="background:${C.blue}"></i><i style="background:${C.orange}"></i><i style="background:${C.aqua}"></i><i style="background:${C.magenta}"></i></span> A+H 行业全景 · 标的深度分析报告</span>
      <span>报告日期 ${esc(analysis.generatedAt ?? meta.fetchedAt)} · 行情截至 ${fmtDate(meta.dataCutoff)}</span>
    </div>
    <div class="cover-head">
      <div class="ch-left">
        <div class="code-row">${codeTags.map((t) => `<span class="code-tag">${esc(t)}</span>`).join("")}<span class="code-tag">${esc(industryL1)} / ${esc(industryL2)}</span>${isBank ? `<span class="code-tag gold">★ 行业龙头</span>` : ""}</div>
        <h1>${esc(meta.name)}</h1>
        <div class="sub-title">${esc(meta.orgName)}${meta.orgNameEn ? ` · ${esc(meta.orgNameEn)}` : ""}</div>
      </div>
      <div class="ch-right">
        <div class="rating-box">
          <div class="rating-label">投资评级（${esc(rating.horizon ?? "12 个月")}）</div>
          <div class="rating-main"><span class="rating-pill">${esc(rating.label)}</span><span class="rating-score">${esc(rating.score ?? "")}</span></div>
        </div>
      </div>
    </div>
    <div class="thesis">${esc(rating.thesis ?? "")}</div>
    <div class="tiles5">
      ${statTiles.map((t) => `<div class="tile"><div class="tl">${esc(t.label)}</div><div class="tv">${esc(t.value)}${t.unit ? `<small>${esc(t.unit)}</small>` : ""}</div><div class="ts">${esc(t.sub)}</div></div>`).join("")}
    </div>
    <div class="cover-grid">
      <div class="card summary-card">
        <h3 class="card-h">核心摘要</h3>
        <ol class="summary-list">${(analysis.summary ?? []).map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
      </div>
      <div class="card target-card">
        <h3 class="card-h">目标价位区间（人民币）</h3>
        <div class="target-nums">
          <div><span class="tn-label">保守</span><span class="tn-val">${target.low.toFixed(1)}</span></div>
          <div class="tn-mid"><span class="tn-label">基准（中枢）</span><span class="tn-val">${target.mid.toFixed(1)}</span></div>
          <div><span class="tn-label">乐观</span><span class="tn-val">${target.high.toFixed(1)}</span></div>
        </div>
        ${targetBar({ width: 430, height: 88, low: target.low, mid: target.mid, high: target.high, price })}
        <div class="target-foot">中枢较现价 <b>${signed(upsideMid)}</b>；${cur.dividendYield != null ? `含股息（${cur.dividendYield.toFixed(2)}%）约 <b>${signed(upsideMid + cur.dividendYield)}</b>` : `近 12 个月无分红`}</div>
        <table class="mini-table">
          <tr><th>估值区间</th><td>PE(TTM) <b>${analysis.valuation?.peRange?.length ? `${analysis.valuation.peRange.join(" – ")}x` : "不适用"}</b></td><td>PB <b>${analysis.valuation?.pbRange?.join(" – ") ?? "—"}x</b></td></tr>
        </table>
      </div>
    </div>
    <div class="key-strip">
      ${keyStrip.map((k) => `<div class="ks"><div class="ks-l">${esc(k.label)}</div><div class="ks-v">${esc(k.value)}${k.unit ? `<small>${esc(k.unit)}</small>` : ""}</div><div class="ks-s">${esc(k.sub)}</div></div>`).join("")}
    </div>
    <div class="adv-grid">
      <div class="card" style="margin-bottom:0">
        <h3 class="card-h">核心优势</h3>
        <ul class="adv-list">${(analysis.company?.highlights ?? []).slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      </div>
      <div class="card" style="margin-bottom:0">
        <h3 class="card-h">主要关注点</h3>
        <ul class="adv-list warn-list">${(analysis.company?.risks ?? analysis.risks ?? []).slice(0, 4).map((x) => `<li>${esc(String(x).split("：")[0])}${String(x).includes("：") ? `：${esc(String(x).split("：").slice(1).join("：").slice(0, 46))}` : ""}</li>`).join("")}</ul>
      </div>
    </div>
    <div class="foot-note">注：本报告基于公开数据与《投资基础》分析方法论自动生成，仅供研究参考，不构成任何投资建议。数据来源与口径见第 6 页。</div>
    ${pfoot(meta, 1, 6)}
  </section>`;

  // ===== 第 2 页：公司与行业 + 收入结构 =====
  const comp = data.composition;
  const latestComp = comp.latest;
  const byProduct = latestComp?.byProduct?.length ? latestComp.byProduct : [];
  const byRegion = latestComp?.byRegion?.length ? latestComp.byRegion : [];
  const prodSum = byProduct.reduce((s, x) => s + (x.income ?? 0), 0) || 1;
  const regionTop = byRegion.slice(0, 6);
  const regionRest = byRegion.slice(6);
  const regionItems = regionTop.map((r) => ({ label: r.name, value: r.income ?? 0, share: r.ratio ?? 0 }));
  if (regionRest.length) {
    const restV = regionRest.reduce((s, x) => s + (x.income ?? 0), 0);
    regionItems.push({ label: "其他地区", value: restV, share: regionRest.reduce((s, x) => s + (x.ratio ?? 0), 0) });
  }
  const productItems = byProduct.filter((p) => (p.ratio ?? 0) >= 0.5).map((p) => ({
    label: p.name.length > 9 ? p.name.slice(0, 9) : p.name,
    value: p.income ?? 0,
    share: p.ratio ?? ((p.income ?? 0) / prodSum) * 100,
    grossMargin: p.grossMargin,
  }));
  // 收入结构趋势（近 6 期，按产品）
  // 东财各报告期产品名称口径不完全一致（如「太阳能光伏发电」vs「光伏发电」、「蒸汽销售」vs「蒸汽」、「其他(补充)」vs「其他」），归并后再做堆叠
  const COMP_ALIAS = { "电": "电力", "电力产品": "电力", "热力产品": "热力", "大宗商品": "煤炭", "商品贸易": "煤炭", "煤炭贸易": "煤炭" };
  const canonCompName = (nm) => {
    let s = String(nm ?? "").trim();
    s = s.replace(/^太阳能(?=光伏|风)/, "").replace(/^其他\s*[（(]补充[)）]$/, "其他");
    s = s.replace(/(销售|业务)$/, "");
    return COMP_ALIAS[s] ?? s;
  };
  // 仅保留半年报/年报口径（Q1、Q3 季报的产品分类口径常与前两者不同，如仅披露「电力销售/其他业务」）
  const periodsAsc = [...comp.periods].filter((p) => /-(06|12)-/.test(p.date ?? "")).slice(0, 6).reverse();
  const seriesNames = [...new Set((latestComp?.byProduct?.map((x) => canonCompName(x.name)) ?? []).filter(Boolean))].slice(0, 5);
  const stackColors = [C.blue, C.orange, C.aqua, C.yellow, C.violet];
  const stackRows = periodsAsc.map((p) => {
    const periodTotal = p.byProduct.reduce((s, x) => s + (x.income ?? 0), 0);
    const parts = {};
    let matched = 0;
    for (const x of p.byProduct) {
      const n = canonCompName(x.name);
      if (seriesNames.includes(n)) { parts[n] = (parts[n] ?? 0) + (x.income ?? 0); matched += x.income ?? 0; }
    }
    // 跳过产品口径不一致的报告期（如季报仅披露「电力销售/其他业务」），避免与产品口径混排
    if (!periodTotal || matched / periodTotal < 0.7) return null;
    const ratioParts = {};
    for (const k of seriesNames) ratioParts[k] = ((parts[k] ?? 0) / matched) * 100;
    return { label: p.label, parts: ratioParts };
  }).filter(Boolean);

  const page2 = `
  <section class="page">
    <div class="sec-title"><span class="sec-no">01</span>公司与行业 · 营业收入结构</div>
    <div class="grid-2-1">
      <div class="card">
        <h3 class="card-h">公司概况与主营业务</h3>
        <p class="p">${esc(analysis.company?.business ?? "")}</p>
        <div class="chip-row">${(analysis.company?.products ?? []).map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>
        <p class="p small"><b>商业模式：</b>${esc(analysis.company?.model ?? "")}</p>
        <div class="kv-grid">
          <div><span>上市日期</span><b>${esc(data.profile?.listingDate ?? "—")}</b></div>
          <div><span>董事长 / 行长</span><b>${esc(data.profile?.chairman ?? "—")}${data.profile?.president ? ` / ${esc(data.profile.president)}` : ""}</b></div>
          <div><span>员工人数</span><b>${data.profile?.employees ? data.profile.employees.toLocaleString("en-US") : "—"}</b></div>
          <div><span>总部地址</span><b>${esc((data.profile?.address ?? "—").slice(0, 22))}</b></div>
        </div>
        ${data.businessReview ? `<div class="review"><b>管理层经营评述（${esc(data.businessReview.reportDate)}）：</b>${esc(data.businessReview.text.slice(0, 210))}…</div>` : ""}
      </div>
      <div class="card">
        <h3 class="card-h">行业定位与竞争格局</h3>
        <div class="chip-row"><span class="chip dark">申万一级 · ${esc(industryL1)}</span><span class="chip">申万二级 · ${esc(industryL2)}</span></div>
        <p class="p small">${esc(analysis.industry?.position ?? "")}</p>
        <p class="p small">${esc(analysis.industry?.landscape ?? "")}</p>
        <p class="p small"><b>对标与相对优势：</b>${esc(analysis.industry?.peers ?? "")}</p>
      </div>
    </div>

    <div class="sec-sub">主营业务收入构成 <span class="muted">（最新报告期 ${esc(latestComp?.date ?? "—")}，按业务 / 产品口径；按地区口径并列）</span></div>
    <div class="grid-2">
      <div class="card">
        <h4 class="card-h2">按业务 / 产品（营业收入 · 占比${byProduct.some((x) => x.grossMargin != null) ? " · 毛利率" : ""}）</h4>
        ${productItems.length ? hbar({
          width: 336, rowH: 30, labelW: 100, valueW: 120, items: productItems, color: C.blue,
          fmtValue: (it) => `${(it.value / 1e8).toFixed(it.value >= 1e10 ? 0 : 0)} 亿 · ${it.share.toFixed(1)}%`,
        }) : `<p class="p small muted">暂无按产品口径的收入构成数据。</p>`}
        ${byProduct.some((x) => x.grossMargin != null) ? `<div class="cap">毛利率：${byProduct.map((x) => `${esc(x.name)} ${x.grossMargin != null ? x.grossMargin.toFixed(1) + "%" : "—"}`).join(" · ")}</div>` : ""}
      </div>
      <div class="card">
        <h4 class="card-h2">按地区（营业收入 · 占比）</h4>
        ${regionItems.length ? hbar({
          width: 336, rowH: 30, labelW: 108, valueW: 96, items: regionItems, color: C.aqua,
          fmtValue: (it) => `${(it.value / 1e8).toFixed(0)} 亿 · ${it.share.toFixed(1)}%`,
        }) : `<p class="p small muted">暂无按地区口径的收入构成数据。</p>`}
      </div>
    </div>

    <div class="sec-sub">收入结构趋势 <span class="muted">（近 ${stackRows.length} 个报告期，按业务口径占比 %) </span></div>
    <div class="card">
      ${legendHtml(seriesNames.map((nm, i) => ({ name: nm, color: stackColors[i % stackColors.length] })))}
      ${stacked100({ width: 700, rows: stackRows, seriesNames, colors: stackColors, rowH: stackRows.length > 5 ? 22 : 27 })}
      <div class="cap">读数：${esc(seriesTrendNote(analysis))}</div>
    </div>
    ${pfoot(meta, 2, 6)}
  </section>`;

  // ===== 第 3 页：近 5 年季度业绩 =====
  const revVals = quarters.map((x) => (x.revenue != null ? x.revenue / 1e8 : null));
  const npVals = quarters.map((x) => (x.netProfit != null ? x.netProfit / 1e8 : null));
  const revYoy = quarters.map((x) => x.revenueYoy);
  const npYoy = quarters.map((x) => x.netProfitYoy);
  const annualRows = [
    ...data.annual.map((a) => ({ label: a.year, revenue: a.revenue, revenueYoy: a.revenueYoy, netProfit: a.netProfit, netProfitYoy: a.netProfitYoy, deduct: a.deductNetProfit, ocf: a.operatingCashFlow, roe: a.roe, grossMargin: a.grossMargin, netMargin: a.netMargin })),
    { label: "TTM", revenue: ttm.revenue, revenueYoy: ttm.revenueYoy, netProfit: ttm.netProfit, netProfitYoy: ttm.netProfitYoy, deduct: ttm.deductNetProfit, ocf: ttm.operatingCashFlow, roe: ttm.roeAnnualized, grossMargin: null, netMargin: ttm.netMargin },
  ];
  const yoyFmt = (v) => `${v > 0 ? "+" : ""}${v.toFixed(0)}%`;
  // 亏损/微利基数导致的极端同比（丨增速丨>400%）会把其余季度压缩成一条直线，绘图时跳过，并在图注说明
  const yoyClamp = (arr) => arr.map((v) => (v != null && Math.abs(v) > 400 ? null : v));
  const yoyExtreme = [...revYoy, ...npYoy].some((v) => v != null && Math.abs(v) > 400);
  const revYoyPlot = yoyClamp(revYoy), npYoyPlot = yoyClamp(npYoy);
  const page3 = `
  <section class="page">
    <div class="sec-title"><span class="sec-no">02</span>近 5 年季度业绩趋势 <span class="sec-sub">${esc(quarters[0].period)} – ${esc(quarters.at(-1).period)} · 共 ${quarters.length} 个季度（单季口径）</span></div>
    <div class="card">
      <h4 class="card-h2">单季营业收入（柱）与单季归母净利润（线）</h4>
      ${legendHtml([{ name: "单季营业收入", color: C.blue }, { name: "单季归母净利润", color: C.orange }])}
      ${comboBarLine({ width: 700, height: 252, labels: qLabels, bars: { values: revVals, color: C.blue }, line: { values: npVals, color: C.orange }, unit: "亿元", tickEvery: 2, fmt: (v) => (v >= 100 ? v.toFixed(0) : v.toFixed(0)) })}
      <div class="cap">读数：${esc(analysis.financial?.growth ?? "")}</div>
    </div>
    <div class="card">
      <h4 class="card-h2">单季同比增速：营业收入 vs 归母净利润</h4>
      ${legendHtml([{ name: "营业收入同比", color: C.blue }, { name: "归母净利润同比", color: C.orange }])}
      ${multiLine({ width: 700, height: 188, labels: qLabels, series: [{ values: revYoyPlot, color: C.blue }, { values: npYoyPlot, color: C.orange }], unit: "%", tickEvery: 2, fmt: yoyFmt })}
      ${yoyExtreme ? `<div class="cap">注：亏损/微利基数或合并范围变化导致的极端同比（丨增速丨>400%）未在图中绘制，完整数据见第 6 页附表。</div>` : ""}
    </div>
    <div class="card">
      <h4 class="card-h2">年度摘要</h4>
      <table class="dt">
        <thead><tr><th>年度</th><th>营业收入</th><th>营收 YoY</th><th>归母净利</th><th>净利 YoY</th><th>扣非净利</th><th>经营现金流</th><th>ROE</th><th>毛利率</th><th>净利率</th></tr></thead>
        <tbody>
          ${annualRows.map((a) => `<tr><td class="b">${esc(a.label)}</td><td>${fmtYi(a.revenue)}</td><td class="${a.revenueYoy < 0 ? "neg" : ""}">${signed(a.revenueYoy)}</td><td>${fmtYi(a.netProfit)}</td><td class="${a.netProfitYoy < 0 ? "neg" : ""}">${signed(a.netProfitYoy)}</td><td>${fmtYi(a.deduct)}</td><td>${fmtYi(a.ocf)}</td><td>${a.roe != null ? a.roe.toFixed(2) + "%" : "—"}</td><td>${a.grossMargin != null ? a.grossMargin.toFixed(1) + "%" : "—"}</td><td>${a.netMargin != null ? a.netMargin.toFixed(1) + "%" : "—"}</td></tr>`).join("")}
        </tbody>
      </table>
      <div class="cap">注：单季值由累计数差分得出（Q2 = 半年报 − 一季报，Q3 = 三季报 − 半年报，Q4 = 年报 − 三季报）；TTM = 最近四个单季之和，ROE 为年化值；银行类公司无「毛利率」口径。</div>
    </div>
    ${pfoot(meta, 3, 6)}
  </section>`;

  // ===== 第 4 页：现金流、资产负债与经营质量 =====
  const cashVals = quarters.map((x) => (x.cashInflow != null ? x.cashInflow / 1e8 : null));
  const bal = data.balance;
  const assetItems = (bal.assetBreakdown ?? []).map((x) => ({ label: x.name, value: x.value, share: (x.value / (bal.totalAssets || 1)) * 100 }));
  const liabItems = (bal.liabilityBreakdown ?? []).map((x) => ({ label: x.name, value: x.value, share: (x.value / (bal.totalLiabilities || 1)) * 100 }));
  const bq = quarters;
  // 亏损或微利季度较多时，「经营现金流 / 净利润」会出现极端值，改用「经营现金流 / 营收」衡量现金创造能力
  const lossQuarters = bq.filter((x) => x.netProfit != null && x.netProfit <= 0).length;
  const ocfQualityMini = lossQuarters / (bq.length || 1) >= 0.35
    ? { title: "经营现金流 / 营收", unit: "%", values: bq.map((x) => (x.operatingCashFlow != null && x.revenue ? (x.operatingCashFlow / x.revenue) * 100 : null)), fmt: (v) => v.toFixed(0), color: C.magenta }
    : { title: "经营现金流 / 净利润", unit: "x", values: bq.map((x) => (x.operatingCashFlow != null && x.netProfit ? x.operatingCashFlow / x.netProfit : null)), fmt: (v) => v.toFixed(2), color: C.magenta };
  const roeExtreme = !isBank && bq.some((x) => x.roeAnnualized != null && Math.abs(x.roeAnnualized) > 100);
  const miniSpecs = isBank
    ? [
        { title: "净息差 NIM", unit: "%", values: bq.map((x) => x.nim), fmt: (v) => v.toFixed(2), color: C.blue },
        { title: "不良贷款率", unit: "%", values: bq.map((x) => x.npl), fmt: (v) => v.toFixed(2), color: C.orange },
        { title: "拨备覆盖率", unit: "%", values: bq.map((x) => x.provisionCoverage), fmt: (v) => v.toFixed(0), color: C.aqua },
        { title: "核心一级资本充足率", unit: "%", values: bq.map((x) => x.coreTier1), fmt: (v) => v.toFixed(2), color: C.violet },
        { title: "年化 ROE", unit: "%", values: bq.map((x) => x.roeAnnualized), fmt: (v) => v.toFixed(1), color: C.green },
        { title: "成本收入比", unit: "%", values: bq.map((x) => x.costIncomeRatio), fmt: (v) => v.toFixed(1), color: C.magenta },
      ]
    : [
        { title: "毛利率", unit: "%", values: bq.map((x) => x.grossMargin ?? x.grossMarginCalc), fmt: (v) => v.toFixed(1), color: C.blue },
        { title: "净利率", unit: "%", values: bq.map((x) => x.netMargin), fmt: (v) => v.toFixed(1), color: C.orange },
        { title: "年化 ROE", unit: "%", values: bq.map((x) => (x.roeAnnualized != null && Math.abs(x.roeAnnualized) > 100 ? null : x.roeAnnualized)), fmt: (v) => v.toFixed(1), color: C.aqua },
        { title: "资产负债率", unit: "%", values: bq.map((x) => x.debtRatio), fmt: (v) => v.toFixed(1), color: C.violet },
        { title: "收现 / 营收", unit: "%", values: bq.map((x) => (x.cashInflow != null && x.revenue ? (x.cashInflow / x.revenue) * 100 : null)), fmt: (v) => v.toFixed(0), color: C.green },
        ocfQualityMini,
      ];
  const cashLabel = isBank ? "收取利息、手续费及佣金的现金（单季）" : "销售商品、提供劳务收到的现金（单季）";
  const page4 = `
  <section class="page">
    <div class="sec-title"><span class="sec-no">03</span>现金流、资产负债与经营质量</div>
    <div class="card">
      <h4 class="card-h2">主营收现 vs 单季营业收入</h4>
      ${legendHtml([{ name: "单季营业收入", color: C.blue }, { name: cashLabel, color: C.orange }])}
      ${comboBarLine({ width: 700, height: 206, labels: qLabels, bars: { values: revVals, color: C.blue }, line: { values: cashVals, color: C.orange }, unit: "亿元", tickEvery: 2, fmt: (v) => (v >= 100 ? v.toFixed(0) : v.toFixed(0)) })}
      <div class="cap">读数：${esc(analysis.financial?.quality ?? "")}</div>
    </div>
    <div class="grid-2">
      <div class="card">
        <h4 class="card-h2">资产结构 <span class="muted">（${esc(bal.reportDate ?? "")} · 总资产 ${fmtMoney(bal.totalAssets)}）</span></h4>
        ${assetItems.length ? hbar({ width: 336, rowH: 27, labelW: 100, valueW: 112, items: assetItems, color: C.blue, fmtValue: (it) => `${fmtMoney(it.value)} · ${it.share.toFixed(1)}%` }) : `<p class="p small muted">暂无数据</p>`}
      </div>
      <div class="card">
        <h4 class="card-h2">负债结构 <span class="muted">（总负债 ${fmtMoney(bal.totalLiabilities)}）</span></h4>
        ${liabItems.length ? hbar({ width: 336, rowH: 27, labelW: 100, valueW: 112, items: liabItems, color: C.aqua, fmtValue: (it) => `${fmtMoney(it.value)} · ${it.share.toFixed(1)}%` }) : `<p class="p small muted">暂无数据</p>`}
      </div>
    </div>
    <div class="card">
      <h4 class="card-h2">${isBank ? "银行专项指标：资产质量 · 资本 · 盈利能力（近 5 年季度）" : "盈利与财务质量指标（近 5 年季度）"}</h4>
      <div class="mini-grid">
        ${miniSpecs.map((m) => `<div class="mini"><div class="mini-t">${esc(m.title)}</div>${miniLine({ width: 216, height: 108, values: m.values, labels: qLabels, color: m.color, fmt: m.fmt })}</div>`).join("")}
      </div>
      ${roeExtreme ? `<div class="cap">注：年化 ROE 图中未绘制丨ROE丨>100% 的极端值（极低或负净资产导致，口径失真）。</div>` : ""}
      <div class="cap">读数：${esc(analysis.financial?.solvency ?? "")}</div>
      <div class="cap">财务面结论：${esc(analysis.financial?.conclusion ?? "")}</div>
    </div>
    ${pfoot(meta, 4, 6)}
  </section>`;

  // ===== 第 5 页：估值分析 =====
  const monthly = data.valuation.monthly;
  const qPts = monthly.filter((p) => /-(03|06|09|12)-/.test(p.date));
  const qPtsLabels = qPts.map((p) => {
    const y = p.date.slice(2, 4), m = p.date.slice(5, 7);
    return `${y}Q${m === "03" ? 1 : m === "06" ? 2 : m === "09" ? 3 : 4}`;
  });
  const mcVals = qPts.map((p) => (p.marketCap != null ? p.marketCap / 1e8 : null));
  const revTtmVals = qPts.map((p) => (p.revenueTtm != null ? p.revenueTtm / 1e8 : null));
  const methodCards = val.methods.map((m) => {
    const metricLabel = m.metric === "pe" ? "PE(TTM)" : m.metric === "pb" ? "PB" : "股息率";
    const curMetric = m.metric === "pe" ? cur.peTtm : m.metric === "pb" ? cur.pb : cur.dividendYield ? cur.dividendYield / 100 : null;
    const curText = m.metric === "dividendYield" ? (curMetric != null ? `${(curMetric * 100).toFixed(2)}%` : "—") : curMetric != null ? `${curMetric.toFixed(2)}x` : "—";
    const implied = `${m.pLow?.toFixed(1)} / ${m.pMid?.toFixed(1)} / ${m.pHigh?.toFixed(1)}`;
    const impliedMult = cur.epsTtm && cur.epsTtm > 0
      ? [m.pLow, m.pMid, m.pHigh].map((p) => `${(p / cur.epsTtm).toFixed(2)}x`).join(" / ")
      : "—";
    return `<div class="mcard">
      <div class="mc-head">
        <span class="mc-name">${esc(m.name)}</span>
        <span>${metricLabel} ${esc(curText)}</span>
        <span>假设 <b>${esc(m.paramText)}</b></span>
        <span class="mc-implied">隐含价（元）<b>${implied}</b></span>
        <span>对应 PE(TTM) <b>${impliedMult}</b></span>
      </div>
      <p class="mc-rat">${esc(m.rationale ?? "")}</p>
    </div>`;
  }).join("");
  // PE 历史区间：仅在样本充分且无极端失真（亏损、微利导致的几百倍 PE）时展示，否则给出说明
  const pePts = monthly.map((p) => p.peTtm).filter((v) => v != null);
  const peSkew = pePts.length && stats.pe?.median ? Math.max(...pePts) / stats.pe.median : 1;
  const peChartOk = cur.peTtm != null && pePts.length / (monthly.length || 1) >= 0.6 && peSkew <= 3;
  const peChartHtml = peChartOk
    ? `${bandChart({ width: 336, height: 140, points: monthly.map((p) => ({ date: p.date, v: p.peTtm })), stats: stats.pe, current: { v: cur.peTtm, percentile: stats.pePercentileNow }, unitLabel: "PE(TTM) · 倍", fmt: (v) => v.toFixed(1) })}
        <div class="stat-line">当前 <b>${cur.peTtm?.toFixed(2)}x</b> · 中位 ${stats.pe?.median}x · 25/75 分位 ${stats.pe?.p25}/${stats.pe?.p75}x · 区间 ${stats.pe?.min}–${stats.pe?.max}x</div>`
    : `<p class="p small muted" style="min-height:128px;display:flex;align-items:center;line-height:1.7">${esc(analysis.valuation?.peChartNote ?? "TTM 归母净利为负或历史 EPS 波动过大，PE(TTM) 失去可比性，本报告以 PB 与正常化盈利作为主要估值锚。")}</p>`;
  const page5 = `
  <section class="page">
    <div class="sec-title"><span class="sec-no">04</span>估值分析与目标价位 <span class="sec-sub">近 5 年月末收盘价 × 当时已披露财报（不复权）</span></div>
    <div class="card">
      <h4 class="card-h2">市值与业绩趋势（《投资基础》示例：TTM 营收柱 + 总市值线，同单位亿元）</h4>
      ${legendHtml([{ name: "TTM 营业收入（亿元）", color: C.blue }, { name: "总市值（亿元）", color: C.orange }])}
      ${comboBarLine({ width: 700, height: 164, labels: qPtsLabels, bars: { values: revTtmVals, color: C.blue }, line: { values: mcVals, color: C.orange }, unit: "亿元", tickEvery: 2, fmt: (v) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : v.toFixed(0)) })}
      <div class="cap">总市值按「季末收盘价 × 当前总股本 ${(q.totalShares / 1e8).toFixed(2)} 亿股」估算，送转/增发会造成小幅偏差。当前 TTM 营收 ${fmtMoney(ttm.revenue)}，总市值 ${fmtMoney(q.totalMarketCap)}，市值 / TTM 营收 = ${(q.totalMarketCap / ttm.revenue).toFixed(2)}x。</div>
    </div>
    <div class="grid-2">
      <div class="card">
        <h4 class="card-h2">PE（TTM）5 年区间</h4>
        ${peChartHtml}
      </div>
      <div class="card">
        <h4 class="card-h2">PB（LF）5 年区间</h4>
        ${bandChart({ width: 336, height: 140, points: monthly.map((p) => ({ date: p.date, v: p.pb })), stats: stats.pb, current: { v: cur.pb, percentile: stats.pbPercentileNow }, unitLabel: "PB(LF) · 倍", fmt: (v) => v.toFixed(2) })}
        <div class="stat-line">当前 <b>${cur.pb?.toFixed(2)}x</b> · 中位 ${stats.pb?.median}x · 25/75 分位 ${stats.pb?.p25}/${stats.pb?.p75}x · 区间 ${stats.pb?.min}–${stats.pb?.max}x</div>
      </div>
    </div>
    <div class="card">
      <h4 class="card-h2">估值方法、隐含股价与关键假设</h4>
      ${methodCards || `<p class="p small muted">未提供估值方法</p>`}
      <div class="sub-h">关键假设</div>
      <ul class="dot-list cols2">${(analysis.valuation?.assumptions ?? []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    </div>
    <div class="card target-card2">
      <h4 class="card-h2">目标价位区间（12 个月 · 人民币）</h4>
      ${targetBar({ width: 700, height: 80, low: target.low, mid: target.mid, high: target.high, price })}
      <div class="cap">${esc(analysis.valuation?.notes ?? "")}</div>
    </div>
    ${pfoot(meta, 5, 6)}
  </section>`;

  // ===== 第 6 页：风险、结论与附录 =====
  const qTableRows = quarters.map((x) => {
    if (isBank) {
      return `<tr><td class="b">${esc(x.period)}</td><td>${n1(toYi(x.revenue))}</td><td class="${(x.revenueYoy ?? 0) < 0 ? "neg" : ""}">${signed(x.revenueYoy)}</td><td>${n1(toYi(x.netProfit))}</td><td class="${(x.netProfitYoy ?? 0) < 0 ? "neg" : ""}">${signed(x.netProfitYoy)}</td><td>${n1(toYi(x.cashInflow))}</td><td>${n1(toYi(x.operatingCashFlow))}</td><td>${x.roeAnnualized != null ? x.roeAnnualized.toFixed(2) + "%" : "—"}</td><td>${x.nim != null ? x.nim.toFixed(2) + "%" : "—"}</td><td>${x.npl != null ? x.npl.toFixed(2) + "%" : "—"}</td><td>${x.provisionCoverage != null ? x.provisionCoverage.toFixed(0) + "%" : "—"}</td><td>${x.coreTier1 != null ? x.coreTier1.toFixed(2) + "%" : "—"}</td></tr>`;
    }
    return `<tr><td class="b">${esc(x.period)}</td><td>${n1(toYi(x.revenue))}</td><td class="${(x.revenueYoy ?? 0) < 0 ? "neg" : ""}">${signed(x.revenueYoy)}</td><td>${n1(toYi(x.netProfit))}</td><td class="${(x.netProfitYoy ?? 0) < 0 ? "neg" : ""}">${signed(x.netProfitYoy)}</td><td>${n1(toYi(x.cashInflow))}</td><td>${n1(toYi(x.operatingCashFlow))}</td><td>${x.grossMargin != null ? x.grossMargin.toFixed(1) + "%" : x.grossMarginCalc != null ? x.grossMarginCalc.toFixed(1) + "%" : "—"}</td><td>${x.netMargin != null ? x.netMargin.toFixed(1) + "%" : "—"}</td><td>${x.debtRatio != null ? x.debtRatio.toFixed(1) + "%" : "—"}</td></tr>`;
  }).join("");
  const qTableHead = isBank
    ? `<tr><th>季度</th><th>营收(亿)</th><th>YoY</th><th>归母净利(亿)</th><th>YoY</th><th>收现(亿)</th><th>经营现金流(亿)</th><th>ROE年化</th><th>净息差</th><th>不良率</th><th>拨备覆盖</th><th>核心一级</th></tr>`
    : `<tr><th>季度</th><th>营收(亿)</th><th>YoY</th><th>归母净利(亿)</th><th>YoY</th><th>收现(亿)</th><th>经营现金流(亿)</th><th>毛利率</th><th>净利率</th><th>资产负债率</th></tr>`;
  const page6 = `
  <section class="page">
    <div class="sec-title"><span class="sec-no">05</span>风险提示与投资结论</div>
    <div class="grid-2-1">
      <div class="card">
        <h3 class="card-h">风险提示</h3>
        <ol class="risk-list">${(analysis.risks ?? []).map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
      </div>
      <div class="card conclusion-card">
        <h3 class="card-h">投资结论</h3>
        <div class="cc-rating"><span class="rating-pill">${esc(rating.label)}</span><span class="muted">${esc(rating.score ?? "")} · ${esc(rating.horizon ?? "12 个月")}</span></div>
        <p class="p small">${esc(analysis.conclusion ?? "")}</p>
        <div class="cc-target">目标价 <b>${target.low.toFixed(1)} – ${target.high.toFixed(1)}</b> 元（中枢 <b>${target.mid.toFixed(1)}</b> 元）</div>
        <div class="cc-target">估值区间 PE(TTM) <b>${analysis.valuation?.peRange?.length ? `${analysis.valuation.peRange.join("–")}x` : "不适用"}</b> · PB <b>${analysis.valuation?.pbRange?.length ? `${analysis.valuation.pbRange.join("–")}x` : "—"}</b></div>
      </div>
    </div>
    <div class="card">
      <h4 class="card-h2">附录：近 5 年季度财务数据（${esc(quarters[0].period)} – ${esc(quarters.at(-1).period)}）</h4>
      <table class="dt qt">
        <thead>${qTableHead}</thead>
        <tbody>${qTableRows}</tbody>
      </table>
    </div>
    <div class="notes">
      <b>数据说明：</b>${esc(analysis.dataNotes ?? "")} 数据来源：${esc(meta.source)}；公司概况与主营构成来自东方财富 F10，历史行情来自东方财富 push2his，实时行情来自 push2。
      ${meta.ah ? `本标的为 A+H 两地上市（H 股 ${esc(meta.ah.code)} ${esc(meta.ah.name)}${q.hk ? `，${fmtDate(meta.dataCutoff)} 收盘 ${q.hk.price.toFixed(2)} 港元` : ""}），财务分析与目标价均采用 A 股人民币口径。` : ""}
      <br/><b>免责声明：</b>本报告由「A+H 行业全景 · 标的分析 Skill」基于公开数据自动生成，仅供学习与研究参考，不构成任何证券买卖建议。估值基于特定假设，实际结果可能因宏观、行业与公司经营变化而与预测存在重大差异。市场有风险，投资需谨慎。
    </div>
    ${pfoot(meta, 6, 6)}
  </section>`;

  return { page1, page2, page3, page4, page5, page6 };
}

function seriesTrendNote(analysis) {
  const t = analysis.financial?.growth ?? "";
  return t.split("。")[0] + "。";
}

function pfoot(meta, page, total) {
  return `<div class="pfoot"><span>A+H 行业全景 · 标的深度分析报告 · ${esc(meta.name)}（${esc(meta.code)}）· 仅供研究参考，不构成投资建议</span><span>${page} / ${total}</span></div>`;
}

const CSS = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; }
body { font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif; color: ${C.ink}; font-size: 11.5px; line-height: 1.5; background: #fff; }
.page { width: 210mm; height: 297mm; padding: 10mm 11mm 12mm; position: relative; overflow: hidden; page-break-after: always; background: #fff; }
.page:last-child { page-break-after: auto; }
@media screen { body { background: #e6e9ef; padding: 14px 0; } .page { margin: 0 auto 16px; box-shadow: 0 2px 14px rgba(0,0,0,0.14); } }
.topbar { display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: ${C.ink2}; padding-bottom: 8px; border-bottom: 1px solid rgba(11,11,11,0.10); margin-bottom: 14px; }
.brand { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: ${C.ink}; }
.logo { display: inline-grid; grid-template-columns: 7px 7px; gap: 1.5px; }
.logo i { display: block; width: 7px; height: 7px; border-radius: 1.5px; }
.cover-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
.code-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.code-tag { font-size: 10px; color: ${C.ink2}; border: 1px solid rgba(11,11,11,0.14); border-radius: 4px; padding: 2px 6px; background: #fafbfc; }
.code-tag.gold { color: ${C.amberText}; background: #fdf1d6; border-color: ${C.amberLine}; font-weight: 600; }
h1 { font-size: 34px; line-height: 1.15; margin: 0; letter-spacing: 0.5px; }
.sub-title { margin-top: 5px; color: ${C.ink2}; font-size: 11px; }
.rating-box { border: 1px solid ${C.amberLine}; background: ${C.amberBg}; border-radius: 10px; padding: 10px 14px; min-width: 168px; }
.rating-label { font-size: 10px; color: ${C.amberText}; }
.rating-main { display: flex; align-items: baseline; gap: 8px; margin-top: 2px; }
.rating-pill { display: inline-block; background: #b45309; color: #fff; font-weight: 700; font-size: 21px; padding: 1px 14px; border-radius: 7px; letter-spacing: 2px; }
.rating-score { font-size: 11px; color: ${C.amberText}; font-weight: 600; }
.thesis { margin: 12px 0 12px; padding: 9px 12px; background: #f5f8fd; border-left: 3px solid ${C.blue}; border-radius: 4px; font-size: 12.5px; font-weight: 600; }
.tiles5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
.tile { border: 1px solid rgba(11,11,11,0.10); border-radius: 9px; padding: 8px 10px; background: #fff; }
.tl { font-size: 10px; color: ${C.ink2}; }
.tv { font-size: 20px; font-weight: 700; line-height: 1.3; font-variant-numeric: tabular-nums; }
.tv small { font-size: 10px; font-weight: 500; color: ${C.ink2}; margin-left: 2px; }
.ts { font-size: 9.5px; color: ${C.ink3}; }
.cover-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 10px; margin-top: 12px; }
.card { border: 1px solid rgba(11,11,11,0.10); border-radius: 10px; padding: 11px 13px; background: #fff; margin-bottom: 9px; }
.card-h { font-size: 12.5px; font-weight: 700; margin: 0 0 7px; }
.card-h2 { font-size: 11.5px; font-weight: 700; margin: 0 0 5px; color: ${C.ink}; }
.muted { color: ${C.ink3}; font-weight: 400; font-size: 10px; }
.summary-list { margin: 0; padding-left: 16px; font-size: 11px; line-height: 1.62; }
.summary-list li { margin-bottom: 5px; }
.summary-list li::marker { color: ${C.blue}; font-weight: 700; }
.target-nums { display: flex; justify-content: space-between; align-items: flex-end; margin: 2px 8px 0; }
.target-nums > div { text-align: center; }
.tn-label { display: block; font-size: 9.5px; color: ${C.ink3}; }
.tn-val { font-size: 21px; font-weight: 700; font-variant-numeric: tabular-nums; color: ${C.ink}; }
.tn-mid .tn-val { font-size: 28px; color: ${C.blue}; }
.target-foot { font-size: 10.5px; color: ${C.ink2}; margin-top: 2px; }
.target-foot b { color: ${C.orange}; font-weight: 700; }
.mini-table { width: 100%; border-collapse: collapse; margin-top: 7px; font-size: 10.5px; }
.mini-table th { text-align: left; color: ${C.ink2}; font-weight: 500; padding: 4px 0; width: 64px; }
.mini-table td { padding: 4px 6px 4px 0; color: ${C.ink2}; }
.mini-table b { color: ${C.ink}; }
.key-strip { display: grid; grid-template-columns: repeat(6, 1fr); gap: 7px; margin-top: 11px; }
.ks { border: 1px solid rgba(11,11,11,0.10); border-radius: 8px; padding: 7px 9px; background: #fafbfc; }
.ks-l { font-size: 9.5px; color: ${C.ink2}; }
.ks-v { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
.ks-v small { font-size: 9px; color: ${C.ink2}; margin-left: 1px; font-weight: 500; }
.ks-s { font-size: 9px; color: ${C.ink3}; }
.foot-note { position: absolute; left: 11mm; right: 11mm; bottom: 9mm; font-size: 9px; color: ${C.ink3}; }
.pfoot { position: absolute; left: 11mm; right: 11mm; bottom: 4.5mm; display: flex; justify-content: space-between; font-size: 8.5px; color: ${C.ink3}; border-top: 1px solid rgba(11,11,11,0.08); padding-top: 3px; }
.sec-title { font-size: 16px; font-weight: 700; margin: 0 0 9px; display: flex; align-items: baseline; gap: 8px; }
.sec-no { font-size: 11px; color: #fff; background: ${C.ink}; border-radius: 5px; padding: 1px 7px; font-weight: 700; letter-spacing: 1px; }
.sec-sub { font-size: 10px; color: ${C.ink3}; font-weight: 400; margin-left: 4px; }
.sec-sub-title { font-size: 11.5px; font-weight: 700; margin: 8px 0 5px; }
.grid-2-1 { display: grid; grid-template-columns: 1.45fr 1fr; gap: 9px; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
.p { font-size: 10.8px; line-height: 1.66; margin: 4px 0; color: ${C.ink}; }
.p.small { font-size: 10.2px; line-height: 1.62; }
.chip-row { display: flex; flex-wrap: wrap; gap: 4px; margin: 5px 0; }
.chip { font-size: 9.5px; border: 1px solid rgba(11,11,11,0.12); border-radius: 4px; padding: 1.5px 6px; color: ${C.ink2}; background: #fafbfc; }
.chip.dark { background: ${C.blueLight}; color: #1757ac; border-color: #cfe0f8; font-weight: 600; }
.kv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; margin-top: 6px; font-size: 9.8px; }
.kv-grid div { display: flex; justify-content: space-between; gap: 6px; border-bottom: 1px dashed rgba(11,11,11,0.08); padding: 2px 0; }
.kv-grid span { color: ${C.ink3}; flex-shrink: 0; }
.kv-grid b { font-weight: 600; text-align: right; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.review { margin-top: 6px; font-size: 9.6px; color: ${C.ink2}; line-height: 1.55; background: #f7f8fa; border-radius: 6px; padding: 6px 8px; }
.legend { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 10px; color: ${C.ink2}; margin: 2px 0 2px; }
.lg { display: inline-flex; align-items: center; gap: 5px; }
.sw { display: inline-block; width: 10px; height: 10px; border-radius: 2px; }
svg.chart { width: 100%; height: auto; display: block; }
svg.chart text { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; }
.tick { fill: ${C.ink3}; font-size: 9.5px; }
.ax-unit { fill: ${C.ink3}; font-size: 9px; }
.dlabel { fill: ${C.ink}; font-size: 10.5px; font-weight: 700; }
.hlabel { fill: ${C.ink}; font-size: 10.5px; }
.hvalue { fill: ${C.ink2}; font-size: 10px; }
.seg { font-size: 9.5px; font-weight: 700; }
.cap { font-size: 9.6px; color: ${C.ink2}; line-height: 1.55; margin-top: 4px; }
.dt { width: 100%; border-collapse: collapse; font-size: 9.8px; font-variant-numeric: tabular-nums; }
.dt th { background: #f3f5f8; color: ${C.ink2}; font-weight: 600; text-align: right; padding: 4px 4px; border-bottom: 1px solid rgba(11,11,11,0.12); white-space: nowrap; }
.dt td { text-align: right; padding: 3.4px 4px; border-bottom: 1px solid rgba(11,11,11,0.07); white-space: nowrap; }
.dt th:first-child, .dt td:first-child { text-align: left; }
.dt td.b { font-weight: 600; color: ${C.ink}; }
.dt td.neg { color: ${C.green}; }
.dt.methods { font-size: 9.3px; white-space: normal; }
.dt.methods th { text-align: left; }
.dt.methods td { text-align: left; white-space: normal; vertical-align: top; line-height: 1.5; padding: 4px 5px; }
.dt.methods td.rat { color: ${C.ink2}; font-size: 9px; }
.mcard { border: 1px solid rgba(11,11,11,0.09); border-radius: 7px; padding: 4px 8px 5px; margin-bottom: 4px; background: #fcfdfe; }
.mc-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 1px 10px; font-size: 9.4px; color: ${C.ink2}; }
.mc-head b { color: ${C.ink}; }
.mc-name { font-weight: 700; color: ${C.ink}; font-size: 10.5px; }
.mc-implied { margin-left: auto; }
.mc-implied b { color: ${C.blue}; font-size: 11px; }
.mc-rat { margin: 3px 0 0; font-size: 9.2px; line-height: 1.55; color: ${C.ink2}; }
.dot-list.cols2 { columns: 2; column-gap: 18px; }
.dot-list.cols2 li { break-inside: avoid; }
.adv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; margin-top: 10px; }
.adv-list { margin: 0; padding-left: 14px; font-size: 10px; line-height: 1.6; color: ${C.ink}; }
.adv-list li { margin-bottom: 2px; }
.adv-list li::marker { color: ${C.blue}; }
.warn-list li::marker { color: ${C.orange}; }
.tc-head { display: flex; align-items: baseline; gap: 10px; }
.tc-note { font-size: 9px; color: ${C.ink3}; line-height: 1.45; }
.dt.qt { font-size: 9.2px; }
.dt.qt th, .dt.qt td { padding: 2.6px 3px; }
.mini-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 8px; }
.mini { border: 1px solid rgba(11,11,11,0.08); border-radius: 7px; padding: 5px 6px 2px; background: #fff; }
.mini-t { font-size: 9.6px; font-weight: 600; color: ${C.ink2}; margin-bottom: 0; }
.stat-line { font-size: 9.8px; color: ${C.ink2}; margin-top: 2px; }
.stat-line b { color: ${C.ink}; }
.sub-h { font-size: 10.5px; font-weight: 700; margin: 7px 0 3px; }
.dot-list { margin: 0; padding-left: 15px; font-size: 9.8px; line-height: 1.6; color: ${C.ink2}; }
.risk-list { margin: 0; padding-left: 15px; font-size: 10px; line-height: 1.62; color: ${C.ink}; }
.risk-list li { margin-bottom: 4px; }
.risk-list li::marker { color: ${C.orange}; font-weight: 700; }
.conclusion-card { background: ${C.amberBg}; border-color: ${C.amberLine}; }
.cc-rating { display: flex; align-items: center; gap: 8px; margin-bottom: 5px; }
.cc-rating .rating-pill { font-size: 15px; padding: 0 10px; }
.cc-target { font-size: 10.5px; color: ${C.ink2}; margin-top: 4px; }
.cc-target b { color: ${C.ink}; }
.notes { margin-top: 7px; font-size: 9px; line-height: 1.6; color: ${C.ink2}; background: #f7f8fa; border-radius: 7px; padding: 7px 10px; }
.notes b { color: ${C.ink}; }
`;

function buildDocument(data, analysis, val) {
  const pages = buildHtml(data, analysis, val);
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(data.meta.name)} 深度分析报告</title><style>${CSS}</style></head>
<body>
${pages.page1}
${pages.page2}
${pages.page3}
${pages.page4}
${pages.page5}
${pages.page6}
</body></html>`;
}

// ---------- Chrome 打印 PDF ----------
function findChrome() {
  const cands = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const c of cands) if (fs.existsSync(c)) return c;
  return null;
}

function printPdf(htmlPath, pdfPath) {
  const chrome = findChrome();
  if (!chrome) throw new Error("未找到 Chrome/Edge，可设置环境变量 CHROME_PATH 后重试");
  fs.mkdirSync(path.dirname(pdfPath), { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "stock-report-chrome-"));
  const res = spawnSync(chrome, [
    "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
    `--user-data-dir=${profile}`, `--print-to-pdf=${pdfPath}`,
    "--virtual-time-budget=5000", "--run-all-compositor-stages-before-draw",
    pathToFileURL(htmlPath).href,
  ], { encoding: "utf8", timeout: 120000 });
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
  if (!fs.existsSync(pdfPath) || fs.statSync(pdfPath).size < 10000) {
    throw new Error(`PDF 生成失败（${chrome}）: ${res.stderr || res.stdout || res.error || ""}`);
  }
}

// ---------- 入口 ----------
function main() {
  const args = process.argv.slice(2);
  const code = args.find((a) => !a.startsWith("--") && !/^--/.test(a));
  if (!code) { console.error("用法: node build-report.mjs <code> [--analysis path] [--out path] [--no-pdf]"); process.exit(1); }
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const dataPath = path.join(ROOT, "reports", code, "data.json");
  if (!fs.existsSync(dataPath)) throw new Error(`缺少数据文件 ${dataPath}，请先运行 fetch-financials.mjs ${code}`);
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const analysisPath = opt("--analysis") ?? path.join(ROOT, "reports", data.meta.code, "analysis.json");
  const analysis = fs.existsSync(analysisPath) ? JSON.parse(fs.readFileSync(analysisPath, "utf8")) : {};
  const val = computeValuation(data, analysis);
  const html = buildDocument(data, analysis, val);
  const htmlPath = path.join(ROOT, "reports", data.meta.code, "report.html");
  fs.writeFileSync(htmlPath, html);
  console.log(`HTML 已生成: ${path.relative(ROOT, htmlPath)} (${(html.length / 1024).toFixed(0)} KB)`);
  console.log(`目标价区间: 低 ${val.target.low} / 中 ${val.target.mid} / 高 ${val.target.high} 元（现价 ${data.quote.price}）`);
  console.log(`估值区间: PE ${analysis.valuation?.peRange?.join("–") ?? "—"}x | PB ${analysis.valuation?.pbRange?.join("–") ?? "—"}x | 评级 ${analysis.rating?.label ?? "—"}`);

  const outPdf = opt("--out") ? path.resolve(opt("--out")) : path.join(ROOT, "public", "reports", `${data.meta.code}.pdf`);
  if (!args.includes("--no-pdf")) {
    printPdf(htmlPath, outPdf);
    console.log(`PDF 已生成: ${path.relative(ROOT, outPdf)} (${(fs.statSync(outPdf).size / 1024).toFixed(0)} KB)`);
  }
  // 更新应用清单
  const manifestPath = path.join(ROOT, "src", "data", "reports.json");
  let manifest = {};
  if (fs.existsSync(manifestPath)) {
    try { manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")); } catch { manifest = {}; }
  }
  const codes = [data.meta.code];
  if (data.meta.ah?.code) codes.push(data.meta.ah.code);
  manifest[data.meta.code] = {
    code: data.meta.code,
    company: data.meta.name,
    title: `${data.meta.name} 深度分析报告`,
    codes,
    pdf: `/reports/${data.meta.code}.pdf`,
    generatedAt: analysis.generatedAt ?? data.meta.fetchedAt,
    rating: analysis.rating?.label ?? null,
    score: analysis.rating?.score ?? null,
    horizon: analysis.rating?.horizon ?? "12 个月",
    price: data.quote.price,
    priceDate: data.meta.dataCutoff,
    targetLow: val.target.low,
    targetMid: val.target.mid,
    targetHigh: val.target.high,
    peRange: analysis.valuation?.peRange ?? null,
    pbRange: analysis.valuation?.pbRange ?? null,
    thesis: analysis.rating?.thesis ?? analysis.summary?.[0] ?? "",
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`已更新应用清单: src/data/reports.json（${Object.keys(manifest).join(", ")}）`);
}

main();
