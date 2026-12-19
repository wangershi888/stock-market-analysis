---
name: stock-analysis
description: 对单只 A 股 / A+H 标的做基本面与财务面深度分析，输出复合图表 PDF 报告（近 5 年 20 个季度营收/净利/收入构成/现金流/资产负债/银行专项指标 + 历史 PE/PB 估值分位 + 目标价位区间与评级），并把报告挂到站内标的详情抽屉。当用户要求“分析某只股票/标的”“生成研究报告/估值/目标价”“做一份 XX 的分析 PDF”时使用。
---

# 标的深度分析 Skill

按《投资基础》方法论（本 skill 的 `references/methodology.md`）：业务 → 行业 → 财务（近 5 年 20 个季度）→ 估值 → 目标价位区间 → 风险。最终产出一份 A4 PDF，并在应用里可点击查看。

所有脚本位于本目录 `scripts/`，从项目根目录执行。

## 工作流（严格按顺序）

### 第 1 步：确认标的

用户可能给名称、A 股代码或港股代码。用下面命令解析（会套用 `src/data/stocks.json` 里的申万行业与 AH 对照）：

```bash
node .claude/skills/stock-analysis/scripts/fetch-financials.mjs 招商银行
# 或 600036 / 03968（A+H 会自动归一到 A 股财报）
```

确认输出包含：名称、代码、申万一级/二级、是否 AH 两地、ORG_TYPE（银行/通用/保险/证券）。

### 第 2 步：抓取数据

```bash
node .claude/skills/stock-analysis/scripts/fetch-financials.mjs <代码或名称>
```

脚本会抓取并写入 `reports/<code>/data.json`（已存在缓存时 12 小时内不重复抓取，加 `--refresh` 强制刷新）：

- F10 公司概况（中文名、英文名、董事长/行长、员工数、经营范围、上市信息）
- 日 K 线（近 5 年不复权 + 前复权各一份，估值分位用不复权）与实时行情（A 股 + H 股价格）
- 近 5 年 + 缓冲期各季度：`MAINFINADATA`、利润表、资产负债表、现金流量表（按 `ORG_TYPE` 自动选 B/I/S/G 报表）
- 主营构成（按产品/业务、按地区，最近 6 个报告期）与最新经营评述
- 分红历史与近 12 个月 TTM 股息
- 派生：单季营收/净利/扣非、TTM、同比、毛利率/净利率、ROE(TTM)、主营收现比、银行专项（净息差、不良率、拨备覆盖率、核心资本充足率、成本收入比）、月末 PE(TTM)/PB 序列及 5 年分位

抓完务必先读 `reports/<code>/data.json` 里的 `derived`、`valuation.stats`、`quote`、`composition`、`businessReview`，核对数字合理性。

### 第 3 步：写分析结论 `reports/<code>/analysis.json`

**由你（模型）基于数据与 `references/methodology.md` 撰写**，不要编造数据里没有的数字。字段如下（完整示例见 `reports/600036/analysis.json`）：

```json
{
  "code": "600036",
  "generatedAt": "YYYY-MM-DD",
  "analyst": "A+H 行业全景 · 标的分析 Skill",
  "rating": { "label": "买入|增持|中性|减持", "score": "如 4/5", "horizon": "12 个月", "thesis": "一句话核心逻辑" },
  "summary": ["要点 1", "要点 2", "要点 3"],
  "company": { "business": "主营业务 2-3 句", "products": ["核心产品/业务线…"], "model": "商业模式判断（产品型/服务型/平台型，直销/分销等）", "highlights": ["核心竞争力 1", "…"], "risks": ["产品层面风险…"] },
  "industry": { "position": "申万行业定位与产业链位置", "landscape": "竞争格局与景气度/周期判断", "peers": "对标公司与相对优势" },
  "financial": { "growth": "成长性判断（引用数据）", "quality": "现金流与利润质量判断", "solvency": "资产负债与偿债能力（银行：资产质量与资本）", "conclusion": "财务面总结" },
  "valuation": {
    "currentPrice": 42.78,
    "currentPeTtm": 6.9,
    "currentPb": 0.91,
    "peRange": [6.0, 7.5],
    "pbRange": [0.90, 1.15],
    "methods": [
      { "name": "PB-ROE / PB 分位", "metric": "pb", "low": 0.95, "mid": 1.05, "high": 1.15, "rationale": "…" },
      { "name": "PE(TTM) 分位", "metric": "pe", "low": 6.3, "mid": 7.0, "high": 7.8, "rationale": "…" },
      { "name": "股息率法", "metric": "dividendYield", "low": 0.045, "mid": 0.05, "high": 0.055, "rationale": "对应股息率越高价格越低，区间会自动取反" }
    ],
    "target": { "low": 39.0, "mid": 45.0, "high": 50.0 },
    "assumptions": ["关键假设 1", "…"],
    "notes": "估值口径说明（如历史分位区间、安全边际）"
  },
  "risks": ["风险 1", "风险 2", "…"],
  "conclusion": "2-3 句最终结论，包含评级与目标价区间",
  "dataNotes": "可选：数据补充说明"
}
```

- `metric` 取值：`pe`（× TTM EPS）、`pb`（× 最新 BPS）、`dividendYield`（TTM 每股股利 ÷ 目标股息率：`low/mid/high` 填目标股息率，数值越大隐含股价越低，因此 low 对应悲观情景取最高股息率、high 对应乐观情景取最低股息率，脚本自动换算）。
- 若 `methods` 各项都给出 `low/mid/high`，脚本会算出各自隐含股价并取中位数汇总成目标区间；也可以直接手填 `valuation.target` 覆盖。
- 评级标准：相对目标中枢空间 >20% 且基本面稳健 → 买入；10–20% → 增持；-10%~+10% → 中性；明显高估 → 减持。

### 第 4 步：生成 PDF 并登记

```bash
node .claude/skills/stock-analysis/scripts/build-report.mjs 600036
# 可选：--analysis path/to/analysis.json  --out public/reports/xxx.pdf  --no-pdf（只生成 HTML）
```

脚本会：
1. 生成 6 页 A4 HTML（含 SVG 复合图表）到 `reports/<code>/report.html`
2. 用本机 Chrome / Edge 无头模式打印为 `public/reports/<code>.pdf`
3. 更新 `src/data/reports.json`（App 的标的详情抽屉据此显示「深度分析报告」入口，A+H 两侧代码都可点开）

### 第 5 步：验收

- 检查 PDF 已生成且大小 > 100KB；用 Chrome 打开 `reports/<code>/report.html` 截图或阅读，确认：图表无重叠、文字无截断、无空白页。
- 检查 `src/data/reports.json` 已包含该标的。
- 运行 `npx tsc --noEmit && npm run build` 确认应用仍可构建。
- 向用户汇报：核心结论、评级、目标价区间、估值区间、风险、PDF 路径。

## 报告页面结构（build-report 自动生成）

1. **封面与摘要**：公司名/代码/行业、现价与关键指标瓷砖、评级、核心结论、目标价位区间可视化、估值区间
2. **公司与行业 + 收入结构**：主营范围、业务点评、主营构成（按产品/地区）、收入结构趋势（100% 堆叠）
3. **近 5 年季度业绩**：单季营收（柱）+ 归母净利（线）复合图、同比增速图、年度摘要表
4. **现金流与资产负债**：主营收现 vs 营收复合图、资产/负债结构横向条形图、关键指标小多图（银行：净息差/不良率/拨备/核心资本/ROE/成本收入比；通用：毛利率/净利率/ROE/资产负债率/货币资金 vs 有息负债）
5. **估值分析**：市值与 TTM 营收趋势复合图（《投资基础》示例风格）、PE/PB 历史区间带图、估值方法表、目标价区间
6. **风险提示、结论与附录**：风险列表、最终结论、20 个季度数据附表、数据来源与免责声明

## 边界与注意事项

- 仅支持 A 股代码为主（6 位）；港股 5 位代码若在 `stocks.json` 中属于 A+H 配对会自动改用 A 股财报，否则报错退出。
- 金融类报表字段与通用公司不同，脚本已按 ORG_TYPE 自动适配；遇到字段缺失（null）时图表/表格会自动跳过并显示「—」。
- 不构成投资建议；所有估值结论必须有数据支撑与假设说明。
- 若 Chrome/Edge 不在默认路径，可设置环境变量 `CHROME_PATH`。
