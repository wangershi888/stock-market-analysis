"use client";

import { useMemo } from "react";
import { STOCKS, STOCK_BY_CODE, L1_NAMES, L2_NAMES, isLeader, type Stock } from "@/lib/stocks";
import { MarketBadge, AhTag, LeaderBadge } from "./Badges";

interface Props {
  onOpenStock: (idx: number) => void;
}

/** AH 两地上市：同一家公司同时在上交所/深交所与港交所挂牌 */
export default function AhPairsView({ onOpenStock }: Props) {
  const pairs = useMemo(() => {
    const list: { a: Stock; aIdx: number; h: Stock; hIdx: number }[] = [];
    STOCKS.forEach((s, i) => {
      if (s.market !== "A" || !s.ah) return;
      const hIdx = STOCK_BY_CODE.get(s.ah);
      if (hIdx === undefined) return;
      list.push({ a: s, aIdx: i, h: STOCKS[hIdx], hIdx });
    });
    list.sort((x, y) => x.a.l1Idx - y.a.l1Idx || x.a.code.localeCompare(y.a.code));
    return list;
  }, []);

  return (
    <div className="space-y-5">
      <header className="rounded-xl border border-hairline bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-semibold tracking-tight text-ink">A + H 两地上市</h2>
              <AhTag title="A+H 两地上市" />
              <span className="text-sm font-medium tabular-nums text-ink-2">{pairs.length} 家</span>
            </div>
            <p className="mt-2 text-sm leading-6 text-ink-2">
              同一家公司分别在上交所/深交所（A 股）与港交所（H 股）挂牌。这里的行业分类统一沿用 A 股的申万口径，
              并已自动覆盖 <span className="font-medium text-ink">{pairs.length}</span> 对、共 {pairs.length * 2} 只标的；点击任一代码查看详情及另一市场对照。
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 text-xs text-ink-2">
            <span className="inline-flex items-center gap-1.5">
              <MarketBadge market="A" long /> A 股
            </span>
            <span className="text-ink-3" aria-hidden>⇄</span>
            <span className="inline-flex items-center gap-1.5">
              <MarketBadge market="H" long /> H 股
            </span>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {pairs.map(({ a, aIdx, h, hIdx }) => (
          <article key={a.code} className="rounded-xl border border-hairline bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex min-w-0 items-center gap-1.5 text-[15px] font-semibold text-ink">
                <span className="truncate">{a.name}</span>
                {(isLeader(aIdx) || isLeader(hIdx)) && <LeaderBadge />}
              </h3>
              <span className="shrink-0 text-[11px] text-ink-3">{a.code} ⇄ {h.code}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-2">
              <span className="rounded bg-soft px-1.5 py-0.5 font-medium">{L1_NAMES[a.l1Idx]}</span>
              <span>{L2_NAMES[a.l2Idx]}</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenStock(aIdx)}
                className="min-w-0 rounded-lg border border-hairline p-2.5 text-left transition-colors hover:border-brand hover:bg-[#f3f8fe]"
              >
                <div className="flex items-center gap-1.5">
                  <MarketBadge market="A" long />
                  <span className="font-mono text-[11px] tabular-nums text-ink-3">{a.code}</span>
                </div>
                <div className="mt-1 truncate text-[13px] font-medium text-ink">{a.name}</div>
              </button>
              <button
                type="button"
                onClick={() => onOpenStock(hIdx)}
                className="min-w-0 rounded-lg border border-hairline p-2.5 text-left transition-colors hover:border-brand hover:bg-[#f3f8fe]"
              >
                <div className="flex items-center gap-1.5">
                  <MarketBadge market="H" long />
                  <span className="font-mono text-[11px] tabular-nums text-ink-3">{h.code}</span>
                </div>
                <div className="mt-1 truncate text-[13px] font-medium text-ink">{h.name}</div>
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
