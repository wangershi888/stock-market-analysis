"use client";

import { useEffect, useState } from "react";
import {
  STOCKS,
  STOCK_BY_CODE,
  L1_NAMES,
  L2_NAMES,
  boardSummary,
  marketFull,
  isLeader,
} from "@/lib/stocks";
import { getReportForStock } from "@/lib/reports";
import { L1_INFO, OVERVIEW_COLUMNS, LAYER_COLORS } from "@/data/relations";
import { MarketBadge, AhTag, LayerDot, LeaderBadge } from "./Badges";

interface Props {
  stockIdx: number | null;
  onClose: () => void;
  onOpenStock: (idx: number) => void;
  onGoIndustry: (l1Idx: number, l2Idx: number | null) => void;
}

export default function StockDrawer({ stockIdx, onClose, onOpenStock, onGoIndustry }: Props) {
  // 记录“正在预览报告的标的索引”，切换标的时自动失效，无需 effect 重置
  const [reportOpenFor, setReportOpenFor] = useState<number | null>(null);
  const reportOpen = stockIdx !== null && reportOpenFor === stockIdx;

  useEffect(() => {
    if (stockIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (reportOpenFor === stockIdx) setReportOpenFor(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stockIdx, onClose, reportOpenFor]);

  // 抽屉打开期间锁定主页面滚动，避免滚动抽屉时带动背景页面；关闭时恢复原状
  useEffect(() => {
    if (stockIdx === null) return;
    const body = document.body;
    const prevOverflow = body.style.overflow;
    const prevPaddingRight = body.style.paddingRight;
    // 补偿滚动条消失带来的宽度变化，避免页面抖动
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    body.style.overflow = "hidden";
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
    return () => {
      body.style.overflow = prevOverflow;
      body.style.paddingRight = prevPaddingRight;
    };
  }, [stockIdx]);

  if (stockIdx === null) return null;
  const s = STOCKS[stockIdx];
  if (!s) return null;
  const report = getReportForStock(s.code, s.ah || undefined);

  const l1Name = L1_NAMES[s.l1Idx];
  const l2Name = L2_NAMES[s.l2Idx];
  const info = L1_INFO[l1Name];
  const layerIdx = OVERVIEW_COLUMNS.findIndex((c) => c.industries.includes(l1Name));
  const layer = layerIdx >= 0 ? OVERVIEW_COLUMNS[layerIdx] : null;
  const layerColor = layerIdx >= 0 ? LAYER_COLORS[layerIdx] : LAYER_COLORS[0];

  const counterpartIdx = s.ah ? STOCK_BY_CODE.get(s.ah) : undefined;
  const counterpart = counterpartIdx !== undefined ? STOCKS[counterpartIdx] : null;

  return (
    <div className="fixed inset-0 z-40">
      <div className="animate-fade-in absolute inset-0 bg-black/25" onClick={onClose} aria-hidden />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${s.name} 标的详情`}
        className="animate-drawer-in absolute right-0 top-0 flex h-full w-full max-w-[420px] flex-col border-l border-hairline bg-surface shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-hairline p-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <MarketBadge market={s.market} long />
              <span className="text-xs text-ink-2">{boardSummary(s)}</span>
              {isLeader(stockIdx) && <LeaderBadge size="md" />}
              {s.ah && <AhTag />}
            </div>
            <h2 className="mt-2 break-words text-xl font-semibold text-ink">{s.name}</h2>
            <div className="mt-1 font-mono text-sm tabular-nums text-ink-2">{s.code}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭详情"
            className="rounded-md p-1.5 text-ink-2 transition-colors hover:bg-soft hover:text-ink"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
            </svg>
          </button>
        </header>

        <div className="thin-scroll flex-1 space-y-6 overflow-y-auto overscroll-contain p-5">
          {report && (
            <section className="rounded-xl border border-[#cfe0f8] bg-[#f5f9ff] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1757ac]">
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 1.5h5.5L13 5v9.5H4z" />
                    <path d="M9.5 1.5V5H13" />
                    <path d="M6 8.5h5M6 11h3.5" />
                  </svg>
                  深度分析报告 · PDF
                </span>
                <span className="text-[11px] text-ink-3">{report.generatedAt}</span>
              </div>
              <div className="mt-1.5 text-[14px] font-semibold text-ink">{report.title}</div>
              <div className="mt-1 text-[11.5px] leading-5 text-ink-2">
                {report.rating && (
                  <>
                    评级 <b className="text-[#8a5a00]">{report.rating}</b>
                  </>
                )}
                {report.targetLow != null && report.targetHigh != null && (
                  <>
                    {" "}· 目标价 <b className="text-ink">{report.targetLow}–{report.targetHigh}</b> 元
                    {report.targetMid != null && <>（中枢 {report.targetMid}）</>}
                  </>
                )}
              </div>
              {report.thesis && <p className="mt-1.5 text-[11.5px] leading-5 text-ink-2">{report.thesis}</p>}
              <button
                type="button"
                onClick={() => setReportOpenFor(stockIdx)}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-85"
              >
                查看分析报告 PDF
                <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M2.5 7h9M8.5 4l3 3-3 3" />
                </svg>
              </button>
            </section>
          )}

          <section>
            <h3 className="text-xs font-medium tracking-wide text-ink-3">申万行业归属</h3>
            <div className="mt-2.5 grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
              <button
                type="button"
                onClick={() => onGoIndustry(s.l1Idx, null)}
                className="rounded-lg border border-hairline bg-surface p-3 text-left transition-colors hover:border-brand hover:bg-[#f3f8fe]"
              >
                <div className="text-[11px] text-ink-3">申万一级</div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <LayerDot color={layerColor} />
                  {l1Name}
                </div>
              </button>
              <div className="flex items-center text-ink-3" aria-hidden>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7h8M8 4l3 3-3 3" />
                </svg>
              </div>
              <button
                type="button"
                onClick={() => onGoIndustry(s.l1Idx, s.l2Idx)}
                className="rounded-lg border border-hairline bg-surface p-3 text-left transition-colors hover:border-brand hover:bg-[#f3f8fe]"
              >
                <div className="text-[11px] text-ink-3">申万二级</div>
                <div className="mt-1 text-sm font-semibold text-ink">{l2Name}</div>
              </button>
            </div>
          </section>

          {info && (
            <section>
              <h3 className="text-xs font-medium tracking-wide text-ink-3">行业逻辑定位</h3>
              <div className="mt-2.5 rounded-lg bg-soft p-3.5">
                <div className="flex items-center gap-2 text-xs text-ink-2">
                  {layer && <LayerDot color={layerColor} />}
                  {layer ? `${layer.name} · ` : ""}
                  <span className="rounded bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-2">{info.tag}</span>
                </div>
                <p className="mt-2 text-[13px] leading-6 text-ink">{info.thesis}</p>
              </div>
            </section>
          )}

          {counterpart && (
            <section>
              <h3 className="text-xs font-medium tracking-wide text-ink-3">A+H 两地上市</h3>
              <p className="mt-2 text-xs leading-5 text-ink-2">
                同一家公司同时在 {s.market === "A" ? "A 股与港股" : "港股与 A 股"} 上市，行业分类统一沿用 A 股申万口径。
              </p>
              <button
                type="button"
                onClick={() => onOpenStock(counterpartIdx as number)}
                className="mt-2.5 flex w-full items-center justify-between gap-3 rounded-lg border border-hairline p-3 text-left transition-colors hover:border-brand hover:bg-[#f3f8fe]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <MarketBadge market={counterpart.market} long />
                  <span className="truncate text-sm font-medium text-ink">{counterpart.name}</span>
                  <span className="font-mono text-xs tabular-nums text-ink-2">{counterpart.code}</span>
                </span>
                <span className="shrink-0 text-xs text-brand">查看 ⇄</span>
              </button>
            </section>
          )}

          <section className="rounded-lg border border-dashed border-hairline-2 p-3 text-xs leading-5 text-ink-2">
            <span className="font-medium text-ink">{marketFull(s.market)}</span> · {boardSummary(s)}
            <br />
            行业分类为申万 2021 体系（本地离线数据，更新于数据构建日）。
          </section>
        </div>
      </aside>

      {/* PDF 报告预览弹窗 */}
      {report && reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6">
          <div
            className="animate-fade-in absolute inset-0 bg-black/45"
            onClick={() => setReportOpenFor(null)}
            aria-hidden
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${report.title} PDF 预览`}
            className="relative flex h-full max-h-[94vh] w-full max-w-[1060px] flex-col overflow-hidden rounded-xl border border-hairline bg-surface shadow-2xl"
          >
            <header className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-ink">{report.title}</div>
                <div className="mt-0.5 truncate text-[11px] text-ink-2">
                  {report.rating ? `评级 ${report.rating}` : ""}
                  {report.targetLow != null ? ` · 目标价 ${report.targetLow}–${report.targetHigh} 元` : ""}
                  {` · 报告日期 ${report.generatedAt}`}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={report.pdf}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-hairline px-2.5 py-1.5 text-xs text-ink-2 transition-colors hover:border-brand hover:text-brand"
                >
                  新窗口打开 ↗
                </a>
                <button
                  type="button"
                  onClick={() => setReportOpenFor(null)}
                  aria-label="关闭报告预览"
                  className="rounded-md p-1.5 text-ink-2 transition-colors hover:bg-soft hover:text-ink"
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                    <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
                  </svg>
                </button>
              </div>
            </header>
            <iframe
              src={`${report.pdf}#view=FitH&navpanes=0`}
              title={`${report.title} PDF`}
              className="min-h-0 w-full flex-1 bg-[#e9ecf1]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
