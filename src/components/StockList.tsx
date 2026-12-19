"use client";

import { useEffect, useRef, useState } from "react";
import { STOCKS, L1_NAMES, L2_NAMES, isLeader } from "@/lib/stocks";
import { MarketBadge, AhTag, LeaderBadge } from "./Badges";

interface Props {
  /** 股票索引列表 */
  items: number[];
  onSelectStock: (idx: number) => void;
  emptyText?: string;
}

const ROW_H = 38;
const OVERSCAN = 10;
const GRID = "grid-cols-[minmax(0,1.7fr)_92px_60px_minmax(0,1fr)_minmax(0,1.2fr)_92px]";

/** 虚拟滚动标的表：可承载全部 8371 只标的或任意搜索结果 */
export default function StockList({ items, onSelectStock, emptyText = "暂无标的" }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(560);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setViewport(el.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 注意：列表内容变化时由父组件通过 key 重新挂载本组件，以重置滚动位置

  const total = items.length;
  const start = Math.max(0, Math.floor(scrollTop / ROW_H) - OVERSCAN);
  const end = Math.min(total, Math.ceil((scrollTop + viewport) / ROW_H) + OVERSCAN);

  if (total === 0) {
    return (
      <div className="rounded-xl border border-hairline bg-surface px-6 py-16 text-center text-sm text-ink-3">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="thin-scroll overflow-x-auto rounded-xl border border-hairline bg-surface">
      <div className="min-w-[760px]">
        {/* 表头 */}
        <div className={`grid ${GRID} h-10 items-center border-b border-hairline bg-[#fafbfc] px-4 text-xs font-medium text-ink-2`}>
          <span>标的</span>
          <span>代码</span>
          <span>市场</span>
          <span>申万一级</span>
          <span>申万二级</span>
          <span>A / H 对照</span>
        </div>
        {/* 虚拟滚动区 */}
        <div
          ref={scrollRef}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          className="thin-scroll h-[min(64vh,640px)] min-h-[380px] overflow-y-auto"
        >
          <div className="relative" style={{ height: total * ROW_H }}>
            {items.slice(start, end).map((stockIdx, k) => {
              const s = STOCKS[stockIdx];
              const i = start + k;
              return (
                <button
                  type="button"
                  key={s.code + s.market}
                  onClick={() => onSelectStock(stockIdx)}
                  style={{ transform: `translateY(${i * ROW_H}px)`, height: ROW_H }}
                  className={`grid ${GRID} absolute left-0 top-0 w-full items-center border-b border-hairline px-4 text-left text-[13px] transition-colors hover:bg-[#f3f8fe]`}
                >
                  <span className="flex min-w-0 items-center gap-1.5 pr-2">
                    <span className="truncate font-medium text-ink">{s.name}</span>
                    {isLeader(stockIdx) && <LeaderBadge />}
                    {s.ah && <AhTag />}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-ink-2">{s.code}</span>
                  <span>
                    <MarketBadge market={s.market} />
                  </span>
                  <span className="truncate pr-2 text-ink-2">{L1_NAMES[s.l1Idx]}</span>
                  <span className="truncate pr-2 text-ink-2">{L2_NAMES[s.l2Idx]}</span>
                  <span className="font-mono text-xs tabular-nums text-ink-3">
                    {s.ah ? `⇄ ${s.ah}` : "—"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
