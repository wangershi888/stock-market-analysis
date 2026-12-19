"use client";

import type { Market } from "@/lib/stocks";

export function MarketBadge({
  market,
  long = false,
  className = "",
}: {
  market: Market;
  long?: boolean;
  className?: string;
}) {
  const isA = market === "A";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded px-1.5 text-[11px] font-semibold leading-[18px] ${
        isA ? "bg-[#e8f1fd] text-[#1757ac]" : "bg-[#fdeee6] text-[#b3491a]"
      } ${className}`}
    >
      {long ? (isA ? "A股" : "港股") : market}
    </span>
  );
}

export function AhTag({ title = "A+H 两地上市，点击可查看另一市场标的" }: { title?: string }) {
  return (
    <span
      title={title}
      className="inline-flex shrink-0 items-center rounded border border-hairline-2 px-1 text-[10px] font-semibold leading-4 tracking-wide text-ink-2"
    >
      AH
    </span>
  );
}

/** 行业核心龙头标记：金色星标 + “龙头”文字，供标的一眼识别 */
export function LeaderBadge({
  size = "sm",
  className = "",
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const md = size === "md";
  return (
    <span
      title="行业核心龙头标的"
      className={`inline-flex shrink-0 items-center gap-0.5 rounded bg-[#fdf1d6] font-semibold text-[#8a5a00] ${
        md ? "px-1.5 text-[11px] leading-[20px]" : "px-1 text-[10px] leading-4"
      } ${className}`}
    >
      <svg width={md ? 10 : 8} height={md ? 10 : 8} viewBox="0 0 10 10" aria-hidden>
        <path d="M5 0.5l1.4 2.8 3.1.45-2.25 2.2.53 3.1L5 7.6 2.22 9.05l.53-3.1L.5 3.75l3.1-.45z" fill="currentColor" />
      </svg>
      龙头
    </span>
  );
}

/** 产业链层级色点（分类色，仅作辅助；层级名称始终以文字呈现） */
export function LayerDot({ color, size = 8 }: { color: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-block shrink-0 rounded-full"
      style={{ width: size, height: size, backgroundColor: color }}
    />
  );
}
