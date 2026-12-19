// 标的深度分析报告清单（由 .claude/skills/stock-analysis 生成并写入 src/data/reports.json）

import raw from "@/data/reports.json";

export interface ReportMeta {
  code: string;
  company: string;
  title: string;
  /** 该报告适用的全部代码（A 股 + 对应 H 股） */
  codes: string[];
  /** PDF 路径（位于 public 下） */
  pdf: string;
  generatedAt: string;
  rating: string | null;
  score: string | null;
  horizon: string;
  price: number | null;
  priceDate: string | null;
  targetLow: number | null;
  targetMid: number | null;
  targetHigh: number | null;
  peRange: number[] | null;
  pbRange: number[] | null;
  thesis: string;
}

export const REPORTS: ReportMeta[] = Object.values(raw as unknown as Record<string, ReportMeta>);

const BY_CODE = new Map<string, ReportMeta>();
for (const r of REPORTS) {
  BY_CODE.set(r.code, r);
  for (const c of r.codes) BY_CODE.set(c, r);
}

/** 根据标的代码（及其 AH 对照代码）查找对应的深度分析报告 */
export function getReportForStock(code: string, ah?: string): ReportMeta | null {
  return BY_CODE.get(code) ?? (ah ? BY_CODE.get(ah) : undefined) ?? null;
}
