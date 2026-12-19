import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "A+H 行业全景 · 申万行业地图",
  description:
    "覆盖全部 A 股与港股的申万一级/二级行业分类图谱，支持全局搜索与产业链上下游关系解读。数据本地存储，离线可查。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
