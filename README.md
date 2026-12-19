# A+H 行业全景 · 申万行业地图

覆盖**全部 A 股 + 港股**的行业分类查看工具：按申万 2021 一级 / 二级行业归类，支持全局搜索（代码 / 简称 / 拼音 / 行业名），并以交互式图谱呈现行业之间的产业链逻辑关系。

数据保存在本地（`src/data/stocks.json`），页面完全离线可用。

## 功能

- **行业全景**：31 个申万一级行业按产业链层级（资源与能源 → 材料与能源转化 → 装备与科技 → 制造与配套 → 消费与服务 → 金融支持）排列；点击任意行业查看旗下全部二级行业与 A+H 标的。
- **龙头标记**：每个板块人工梳理核心龙头（`src/data/leaders.ts`，覆盖 31 个一级 / 124 个二级行业，A+H 两地上市自动双边标记）：行业卡片显示龙头速览，行业详情顶部有「核心龙头」快捷条，标的芯片与列表带金色 ★ 龙头徽标并置顶，搜索同分时龙头优先。
- **全部标的表**：虚拟滚动列表呈列全部 8371 只标的（A 股 5588 + 港股 2783），支持 全部 / A股 / 港股 / AH 两地 筛选。
- **全局搜索**：支持股票代码、中文简称、拼音首字母（`gzmt`）、全拼（`guizhoumaotai`）以及行业名称；快捷键 `/` 或 `Ctrl/Cmd + K` 聚焦搜索框。
- **产业链关系**：88 条一级行业关系边 + 4 条重点产业链（能源基础链、汽车制造链、地产周期链、半导体算力链）；点击节点高亮上下游并给出逻辑解读，节点可下钻到对应申万行业标的。
- **AH 两地上市**：自动配对 200 家 A+H 公司，提供专门列表与详情抽屉内的跨市场对照；行业分类沿用 A 股申万口径，保证同一家公司口径一致。
- **标的详情抽屉**：申万一级 / 二级归属（可点击跳转）、行业逻辑定位、AH 对照切换。
- **标的深度分析报告（PDF）**：通过内置 Skill `.claude/skills/stock-analysis` 生成（近 5 年 20 个季度财报 + 复合图表 + 历史 PE/PB 分位 + 目标价位区间与评级）。已生成报告的标的（如招商银行 600036 / 03968），在详情抽屉顶部会显示「深度分析报告 · PDF」入口，点击即可站内预览；报告 PDF 位于 `public/reports/<code>.pdf`，清单见 `src/data/reports.json`。

## 快速开始

```bash
npm install
npm run dev      # 开发服务器 http://localhost:3000
npm run build    # 生产构建
npm start        # 启动生产服务
```

## 数据说明

数据由 `scripts/fetch-data.mjs` 构建并写入 `src/data/stocks.json`：

| 数据 | 来源 | 说明 |
| --- | --- | --- |
| A 股在册清单 | 新浪财经 A 股列表 | 当前上市的沪 / 深 / 北交所标的，过滤退市残留 |
| A 股申万行业 | 东方财富 A 股列表 `f100` 字段 | 直接返回申万二级名称，经 `scripts/sw-mapping.mjs` 归并到 31 个申万一级 |
| 港股在册清单 | 新浪财经港股列表 | 剔除人民币双柜台（8xxxx 代码） |
| 港股行业 | 东方财富港股 F10 档案（`INDUSTRY_TYPE`） | 经 `scripts/hk-mapping.mjs` 映射到同一套申万一级 / 二级；A+H 公司直接沿用 A 股分类 |
| AH 配对 | A/H 简称匹配 + 人工别名表 + 排除表 | 共 200 对 |

刷新数据：

```bash
npm run fetch-data              # 优先使用 scripts/cache 缓存，缺失时联网抓取
node scripts/fetch-data.mjs --refresh   # 忽略缓存全量重抓
node scripts/fetch-data.mjs --list-ah   # 输出 AH 配对清单
```

> 注意：东方财富 `push2` 接口有 IP 级限流，脚本已内置缓存与重试；抓取频率过高时可能长时间无法刷新，复用缓存即可。

## 标的深度分析 Skill

`.claude/skills/stock-analysis/` 是一个可复用的 Claude Code Skill：对任意 A 股 / A+H 标的（港股 5 位代码会自动归一到 A 股财报）生成 6 页 A4 深度分析 PDF（基本面 → 收入结构 → 5 年季度业绩趋势 → 现金流/资产负债/银行专项 → 估值区间与目标价位 → 风险与附录），并把报告登记到应用里。

```bash
# 1) 抓取数据（缓存 12 小时，--refresh 强制刷新）→ reports/<code>/data.json
node .claude/skills/stock-analysis/scripts/fetch-financials.mjs 招商银行
# 2) 由模型撰写 reports/<code>/analysis.json（评级、结论、估值方法参数与假设）
# 3) 生成 PDF 并更新 src/data/reports.json → public/reports/<code>.pdf
node .claude/skills/stock-analysis/scripts/build-report.mjs 600036
```

- 方法论见 `references/methodology.md`（基于《投资基础》方法论整理）
- 示例产物：`reports/600036/`（招商银行数据与分析）、`public/reports/600036.pdf`
- 数据来源：东方财富 F10 财报（按 `ORG_TYPE` 自动选择银行 B / 通用 G / 保险 I / 证券 S 报表）、主营构成、分红、push2 行情与 push2his 日 K

## 目录结构

```
.claude/skills/stock-analysis/   # 标的深度分析 Skill（SKILL.md + 方法论 + 数据/报告脚本）
reports/<code>/                  # 每只标的的抓取数据 data.json 与分析结论 analysis.json
public/reports/<code>.pdf        # 生成的报告 PDF（站内详情抽屉可预览）
scripts/
  fetch-data.mjs        # 数据管线：抓取 + 行业映射 + AH 配对 + 拼音生成 -> src/data/stocks.json
  sw-mapping.mjs        # 申万二级 -> 一级映射（128 个二级）
  hk-mapping.mjs        # 港股 F10 行业 -> 申万映射（含代码 / 名称规则覆盖）
src/
  app/                  # Next.js App Router 页面与全局样式
  data/
    stocks.json         # 本地标的库（紧凑元组格式，约 550 KB）
    leaders.ts          # 各申万一级行业核心龙头配置（人工梳理）
    relations.ts        # 人工梳理的行业分层、88 条关系边与 4 条重点产业链
  lib/stocks.ts         # 类型、索引、搜索（代码 / 简称 / 拼音）
  components/
    StockExplorer.tsx   # 主框架：搜索、Tab、状态与导航
    IndustryOverview.tsx# 行业总览与行业详情
    StockList.tsx       # 虚拟滚动标的表
    StockDrawer.tsx     # 标的详情抽屉（含 AH 切换与深度报告 PDF 预览）
    AhPairsView.tsx     # AH 两地上市列表
    RelationView.tsx    # 产业链关系：全景图谱 + 重点链条 + 侧栏解读
    IndustryGraph.tsx   # 通用 SVG 关系图组件
```

## 免责声明

本项目仅供行业研究与学习参考，不构成任何投资建议。行业分类来自公开数据源（东方财富 / 新浪财经），可能存在个别标的归类偏差。
