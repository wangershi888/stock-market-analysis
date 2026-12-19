// 行业关系知识库（人工梳理）：申万一级行业在产业链中的分层、核心逻辑与上下游关系，
// 以及四条重点产业链（能源基础链、汽车制造链、地产周期链、半导体算力链）的二级行业拆解。

import { L1_NAMES, L2_NAMES, L2_L1 } from "@/lib/stocks";

export type EdgeKind = "supply" | "energy" | "demand" | "support";

export const EDGE_KIND_META: Record<EdgeKind, { label: string; color: string; width: number; dash: string }> = {
  supply: { label: "上游供给", color: "#257de0", width: 2, dash: "" },
  energy: { label: "能源基础", color: "#f47230", width: 2.6, dash: "" },
  demand: { label: "需求拉动", color: "#00b894", width: 2, dash: "5 4" },
  support: { label: "金融支持", color: "#6a4ce2", width: 2, dash: "5 4" },
};

// 分类色（参考 dataviz 默认调色板，固定顺序取前 6 个 slot）
export const LAYER_COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"];

export interface OverviewColumn {
  name: string;
  desc: string;
  industries: string[];
}

/** 全景图谱的 6 个纵向层级（从左到右：上游资源 → 下游消费 → 金融支持） */
export const OVERVIEW_COLUMNS: OverviewColumn[] = [
  {
    name: "资源与能源",
    desc: "一切产业的起点：燃料、金属、农产品",
    industries: ["煤炭", "石油石化", "有色金属", "农林牧渔"],
  },
  {
    name: "材料与能源转化",
    desc: "把资源加工成材料、建材与电力",
    industries: ["基础化工", "钢铁", "建筑材料", "电力设备", "公用事业"],
  },
  {
    name: "装备与科技",
    desc: "生产装备、电子硬件、软件与连接",
    industries: ["机械设备", "电子", "国防军工", "计算机", "通信", "传媒", "环保"],
  },
  {
    name: "制造与配套",
    desc: "整机、零部件与消费制造",
    industries: ["汽车", "家用电器", "轻工制造", "纺织服饰", "医药生物", "美容护理", "建筑装饰", "交通运输"],
  },
  {
    name: "消费与服务",
    desc: "贴近终端需求：吃穿用住行与服务",
    industries: ["食品饮料", "商贸零售", "社会服务", "房地产"],
  },
  {
    name: "金融支持",
    desc: "为全产业链提供融资、保险与风险定价",
    industries: ["银行", "非银金融", "综合"],
  },
];

/** 每个申万一级行业在产业链中的定位标签与逻辑说明 */
export const L1_INFO: Record<string, { tag: string; thesis: string }> = {
  农林牧渔: { tag: "衣食之源", thesis: "粮油肉奶等食品原料、棉花羊毛等纺织原料的起点，下游对接食品饮料与纺织服饰。" },
  基础化工: { tag: "中游材料", thesis: "把煤、油、气等原料转化为塑料、橡胶、化纤、涂料、农化与电子化学品，渗透几乎所有制造业。" },
  钢铁: { tag: "中游材料", thesis: "工业脊梁：上游依赖焦煤与铁矿，下游服务建筑、机械、汽车、家电与造船。" },
  有色金属: { tag: "工业维生素", thesis: "铜铝支撑电力与建筑，锂钴镍驱动电池，稀土与稀贵金属服务电子和国防军工。" },
  电子: { tag: "底层硬件", thesis: "半导体、元件、光学光电子与消费电子，是计算机、通信、汽车、家电的底层硬件。" },
  汽车: { tag: "制造链主", thesis: "整车向上拉动玻璃、轮胎、电池、芯片等零部件，再传导到材料与能源，是制造业链主之一。" },
  家用电器: { tag: "耐用消费", thesis: "上游依赖钢铁、有色、电子与化工，需求与地产竣工周期和以旧换新政策相关。" },
  食品饮料: { tag: "必需消费", thesis: "上游为农林牧渔与包装材料，需求刚性、现金流稳定，渠道以商贸零售为主。" },
  纺织服饰: { tag: "消费制造", thesis: "从化纤/棉花到面料再到品牌服饰与饰品，上游为石化与农业，下游对接零售与电商。" },
  轻工制造: { tag: "消费制造", thesis: "造纸、包装印刷、家居用品与文娱用品，受益于电商包装、家居消费与潮玩经济。" },
  医药生物: { tag: "刚需+创新", thesis: "化学制药、中药、生物制品、器械、医疗服务与医药商业，上游依赖基础化工与生命科学工具。" },
  公用事业: { tag: "能源公用", thesis: "电力与燃气是全社会运转的血液：火电依赖动力煤，输配能力取决于电力设备。" },
  交通运输: { tag: "物流血脉", thesis: "物流、铁路公路、航运港口与航空机场，承载大宗商品、快递与出行客流。" },
  房地产: { tag: "周期源头", thesis: "开发投资拉动建材与施工；竣工后带动家电、家居等后周期消费，高度依赖金融支持。" },
  商贸零售: { tag: "渠道终端", thesis: "百货超市、互联网电商、专业连锁与贸易，把各消费品送到终端消费者手中。" },
  社会服务: { tag: "服务消费", thesis: "教育、酒店餐饮、旅游及景区、专业服务与体育，受益于出行与居民服务消费升级。" },
  综合: { tag: "多元化", thesis: "多元化经营，业务横跨多个行业，缺乏统一的产业链位置。" },
  建筑材料: { tag: "中游材料", thesis: "水泥、玻璃、玻纤与装修建材直接服务地产与基建；玻璃原片还是汽车玻璃和光伏玻璃的上游。" },
  建筑装饰: { tag: "施工组织", thesis: "房屋建设、基础建设与专业工程：上游是钢铁、水泥、玻璃、工程机械，下游交付地产与基建。" },
  电力设备: { tag: "能源装备", thesis: "电池、光伏、风电、电网设备与电机，把一次能源转化为可用电力并驱动电动车。" },
  国防军工: { tag: "国防科技", thesis: "航空航天、航海、地面兵装与军工电子，上游依赖有色新材料、特钢、基础化工与电子。" },
  计算机: { tag: "软件赋能", thesis: "软件开发、IT服务与计算机设备，向汽车智驾、工业软件、金融IT和传媒持续赋能。" },
  传媒: { tag: "内容流量", thesis: "游戏、影视、广告、出版与数字媒体，连接消费互联网、品牌营销与文旅服务。" },
  通信: { tag: "连接基础设施", thesis: "通信设备（光模块、交换、基站）与运营商服务，是算力、互联网和移动应用的网络底座。" },
  银行: { tag: "信贷基石", thesis: "通过信贷与结算向地产、基建、制造和消费提供资金，是实体经济融资的主要来源。" },
  非银金融: { tag: "直接融资", thesis: "证券、保险与多元金融：直接融资服务、风险保障与车险/新能源等产业金融。" },
  煤炭: { tag: "基础能源", thesis: "一次能源压舱石：动力煤发电供热，焦煤炼焦支撑钢铁，煤化工延伸出化工原料。" },
  石油石化: { tag: "能源+化工源", thesis: "既是交通燃料来源，也是石化产业链起点——石脑油裂解出塑料、橡胶、化纤等合成材料。" },
  环保: { tag: "绿色治理", thesis: "环境治理、固废污水与环保设备，服务工业与城市的基础设施，受政策与公用事业需求驱动。" },
  美容护理: { tag: "消费升级", thesis: "化妆品、医美与个护用品：上游是化工原料与生物技术，下游是电商与专柜零售。" },
  机械设备: { tag: "生产装备", thesis: "通用/专用设备、工程机械、自动化与轨交设备，是各行业扩产升级的“卖铲人”。" },
};

export interface RelationEdge {
  from: string;
  to: string;
  kind: EdgeKind;
  /** 一句话关系标签 */
  label: string;
  /** 逻辑解释 */
  detail: string;
}

/** 申万一级行业之间的核心关系边：from 供给 / 拉动 / 支持 to */
export const L1_EDGES: RelationEdge[] = [
  // ---------- 能源基础 ----------
  { from: "煤炭", to: "公用事业", kind: "energy", label: "动力煤 → 火电", detail: "动力煤燃烧发电供热，是火电与北方供暖的主要燃料，占煤炭消费的大头。" },
  { from: "煤炭", to: "钢铁", kind: "energy", label: "炼焦煤 → 焦炭 → 炼铁", detail: "炼焦煤制成焦炭，作为高炉炼铁的还原剂与燃料，是长流程炼钢的必需原料。" },
  { from: "煤炭", to: "基础化工", kind: "energy", label: "煤化工原料", detail: "煤制烯烃、煤制乙二醇、合成氨等煤化工路线，为化工提供基础原料。" },
  { from: "煤炭", to: "建筑材料", kind: "energy", label: "窑炉燃料", detail: "水泥熟料煅烧与玻璃熔窑需要大量燃料，煤炭与天然气是主要能源。" },
  { from: "石油石化", to: "基础化工", kind: "energy", label: "石脑油 → 石化原料", detail: "原油炼化产生的石脑油裂解为乙烯、丙烯，进而生产塑料、橡胶、化纤等合成材料。" },
  { from: "石油石化", to: "交通运输", kind: "energy", label: "成品油 → 燃料", detail: "汽柴油、航空煤油、燃料油分别支撑公路、航空与航运，是交通运输最大的成本项之一。" },
  { from: "石油石化", to: "汽车", kind: "energy", label: "燃油 → 用车能源", detail: "燃油车以汽油/柴油为动力，油价波动直接影响用车成本与燃油车需求。" },
  { from: "公用事业", to: "有色金属", kind: "energy", label: "电力 → 电解铝/铜", detail: "电解铝与精炼铜是典型高耗电环节，电力成本在电解铝成本中占比很高。" },
  { from: "公用事业", to: "基础化工", kind: "energy", label: "电力 → 电石/合成氨", detail: "电石、氯碱、合成氨等高耗电化工品对电价高度敏感。" },
  { from: "公用事业", to: "钢铁", kind: "energy", label: "电力 → 电炉/轧钢", detail: "电弧炉短流程炼钢与轧钢环节消耗大量电力。" },
  { from: "公用事业", to: "计算机", kind: "energy", label: "电力 → 算力中心", detail: "数据中心与算力网络持续耗电，稳定、低成本的电力是算力扩张的硬约束。" },
  { from: "电力设备", to: "公用事业", kind: "supply", label: "发电/电网设备", detail: "光伏、风电、电池与电网设备决定电源结构与电力输配能力，是电力系统的装备供给方。" },
  { from: "电力设备", to: "汽车", kind: "supply", label: "电池/电机/电控", detail: "电池、电机、电控（三电）是新能源汽车的核心部件，由电力设备行业供给。" },

  // ---------- 有色 / 钢铁 / 建材 ----------
  { from: "有色金属", to: "电力设备", kind: "supply", label: "铜铝锂钴镍", detail: "铜用于电缆与电机，铝用于光伏边框与轻量化，锂钴镍是动力电池正极与电解质的关键金属。" },
  { from: "有色金属", to: "电子", kind: "supply", label: "靶材/铜箔/稀土", detail: "高纯金属靶材、铜箔与铜互连、稀土磁材是半导体、元件和光电器件的基础材料。" },
  { from: "有色金属", to: "汽车", kind: "supply", label: "铝镁轻量化、铜线束", detail: "铝合金用于车身与轮毂轻量化，铜线束与电机绕组是整车电气化的基础。" },
  { from: "有色金属", to: "家用电器", kind: "supply", label: "铜管/铝箔", detail: "空调铜管、冰箱铝箔与电机绕组等家电基础材料。" },
  { from: "有色金属", to: "国防军工", kind: "supply", label: "钛合金/高温合金/稀土", detail: "钛材、高温合金与稀土永磁等特材是航空航天、舰船和精确制导装备的关键材料。" },
  { from: "有色金属", to: "建筑装饰", kind: "supply", label: "铜铝管材/幕墙型材", detail: "建筑用铝型材、铜水管与装饰金属材料。" },
  { from: "钢铁", to: "建筑装饰", kind: "supply", label: "螺纹钢/型钢", detail: "建筑业是钢铁最大下游，螺纹钢、线材、型钢用于房建与基建主体结构。" },
  { from: "钢铁", to: "机械设备", kind: "supply", label: "装备用钢", detail: "工程机械、通用与专用设备的结构件、轴承钢与模具钢来自钢铁行业。" },
  { from: "钢铁", to: "汽车", kind: "supply", label: "汽车板/冲压件原料", detail: "冷轧汽车板、镀锌板、高强钢是车身冲压件与白车身的主要原料。" },
  { from: "钢铁", to: "家用电器", kind: "supply", label: "冷轧板/镀锌板", detail: "冰箱、洗衣机、空调外壳与结构件大量使用冷轧与镀锌钢板。" },
  { from: "钢铁", to: "国防军工", kind: "supply", label: "造船板/装甲/特钢", detail: "舰船用高强钢、装甲钢与特钢支撑国防装备制造。" },
  { from: "钢铁", to: "电力设备", kind: "supply", label: "风电塔筒/硅钢", detail: "风电塔筒、变压器与电机硅钢片等电力装备的核心材料。" },
  { from: "建筑材料", to: "建筑装饰", kind: "supply", label: "水泥/玻璃/装修建材", detail: "水泥混凝土、建筑玻璃、防水涂料与陶瓷管材等由建筑材料行业供给施工与装修。" },
  { from: "建筑材料", to: "汽车", kind: "supply", label: "浮法玻璃 → 汽车玻璃", detail: "浮法玻璃原片是汽车玻璃的上游；汽车玻璃企业（如福耀玻璃）归入汽车零部件。" },
  { from: "建筑材料", to: "电力设备", kind: "supply", label: "玻纤 → 风电叶片", detail: "玻璃纤维用于风电叶片；光伏玻璃（福莱特等）归入电力设备-光伏设备，其玻璃原片同样来自建筑材料。" },

  // ---------- 基础化工 ----------
  { from: "基础化工", to: "汽车", kind: "supply", label: "塑料/橡胶/涂料/化纤", detail: "轮胎（合成橡胶）、内外饰（塑料）、涂料、胶粘剂与化纤面料均来自基础化工。" },
  { from: "基础化工", to: "家用电器", kind: "supply", label: "塑料件/涂料/制冷剂", detail: "家电外壳塑料、防腐涂料、保温材料与制冷剂等化工品。" },
  { from: "基础化工", to: "纺织服饰", kind: "supply", label: "化纤原料", detail: "涤纶、锦纶、氨纶等化学纤维是纺织制造最主要的原料来源。" },
  { from: "基础化工", to: "农林牧渔", kind: "supply", label: "化肥/农药/兽药", detail: "农化制品为种植业与养殖业提供化肥、农药与动物保健产品，影响粮食产量与成本。" },
  { from: "基础化工", to: "医药生物", kind: "supply", label: "原料药/中间体", detail: "化学制药所需原料药与中间体、辅料及药用包装材料大量来自基础化工。" },
  { from: "基础化工", to: "建筑材料", kind: "supply", label: "涂料/防水/管材", detail: "建筑涂料、防水材料、塑料管材、保温材料与胶粘剂等装修建材属于化工下游。" },
  { from: "基础化工", to: "轻工制造", kind: "supply", label: "包装材料/造纸化学品", detail: "塑料与纸包装材料、造纸助剂等由基础化工供给。" },
  { from: "基础化工", to: "美容护理", kind: "supply", label: "日化原料", detail: "表面活性剂、香精香料、防晒剂与保湿剂等日化原料来自基础化工。" },
  { from: "基础化工", to: "电子", kind: "supply", label: "化工原料 → 电子化学品", detail: "光刻胶、湿电子化学品、电子特气等电子化学品（申万二级电子化学品Ⅱ归入电子一级行业）所需的基础化工原料由基础化工供给。" },
  { from: "基础化工", to: "电力设备", kind: "supply", label: "电解液/隔膜/胶膜", detail: "锂电池电解液、隔膜涂覆材料、光伏封装胶膜（EVA/POE）等来自化工行业。" },

  // ---------- 农林牧渔 ----------
  { from: "农林牧渔", to: "食品饮料", kind: "supply", label: "粮油肉奶原料", detail: "粮油、畜禽肉、乳品与果蔬等农产品是食品加工与饮料制造的主要原料。" },
  { from: "农林牧渔", to: "纺织服饰", kind: "supply", label: "棉花/羊毛/羽绒", detail: "棉花、羊毛、羽绒与皮革等天然纤维是纺织与服装制造的上游原料。" },
  { from: "农林牧渔", to: "医药生物", kind: "supply", label: "中药材/生物原料", detail: "中药材种植与动物源生物原料是中药及部分生物制品的基础。" },

  // ---------- 机械设备 ----------
  { from: "机械设备", to: "煤炭", kind: "supply", label: "煤机装备", detail: "采煤机、掘进机、安全装备等煤机由机械设备行业供给。" },
  { from: "机械设备", to: "有色金属", kind: "supply", label: "矿山/冶金设备", detail: "矿山采选设备与冶炼轧制设备支撑金属生产。" },
  { from: "机械设备", to: "基础化工", kind: "supply", label: "化工装备", detail: "压力容器、反应釜、泵阀与分离设备等化工装备。" },
  { from: "机械设备", to: "电力设备", kind: "supply", label: "风电/光伏/锂电设备", detail: "风电零部件与整机、光伏电池片设备、锂电池生产设备由机械设备（及电力设备）供给。" },
  { from: "机械设备", to: "汽车", kind: "supply", label: "冲压/焊装/涂装/总装线", detail: "整车四大工艺产线及零部件加工设备由机械设备行业提供。" },
  { from: "机械设备", to: "电子", kind: "supply", label: "半导体/面板设备", detail: "光刻、刻蚀、薄膜沉积、检测等半导体设备与面板设备。" },
  { from: "机械设备", to: "国防军工", kind: "supply", label: "军工装备配套", detail: "航空航天与舰船制造所需的高端机床、锻压与检测装备。" },
  { from: "机械设备", to: "建筑装饰", kind: "supply", label: "工程机械", detail: "挖掘机、起重机、混凝土机械等工程机械直接服务基建与房建施工。" },
  { from: "机械设备", to: "轻工制造", kind: "supply", label: "包装/印刷/纺织机械", detail: "包装印刷设备、造纸与纺织专用设备支撑轻工制造扩产。" },
  { from: "机械设备", to: "食品饮料", kind: "supply", label: "食品加工与包装机械", detail: "食品加工、灌装、包装与冷链设备服务食品饮料生产。" },
  { from: "机械设备", to: "环保", kind: "supply", label: "环保装备", detail: "除尘、污水与固废处理设备由机械设备与环保设备行业供给。" },

  // ---------- 电子 / 计算机 / 通信 / 传媒 ----------
  { from: "电子", to: "计算机", kind: "supply", label: "芯片/存储/服务器", detail: "CPU/GPU、存储芯片、主板与服务器整机由电子行业供给。" },
  { from: "电子", to: "通信", kind: "supply", label: "光模块/射频/交换芯片", detail: "光芯片与光模块、射频器件与通信芯片是通信设备的核心元件。" },
  { from: "电子", to: "汽车", kind: "supply", label: "车载芯片/光学/传感器", detail: "MCU、功率半导体、摄像头/激光雷达与智能座舱屏幕等汽车电子。" },
  { from: "电子", to: "家用电器", kind: "supply", label: "面板/控制器/功率器件", detail: "显示面板、智能控制器、功率半导体与传感器等家电电子部件。" },
  { from: "电子", to: "国防军工", kind: "supply", label: "军工电子/雷达", detail: "雷达、通信导航、军用芯片与光电探测等军工电子系统。" },
  { from: "电子", to: "机械设备", kind: "supply", label: "工控芯片/传感器", detail: "工业控制芯片、传感器、伺服驱动等支撑自动化设备。" },
  { from: "计算机", to: "汽车", kind: "supply", label: "智能驾驶/座舱软件", detail: "智能驾驶算法、座舱操作系统与车联网软件提升整车智能化水平。" },
  { from: "计算机", to: "机械设备", kind: "supply", label: "工业软件/自动化控制", detail: "CAD/CAE、PLC、工业互联网与机器视觉等推进智能制造。" },
  { from: "计算机", to: "非银金融", kind: "supply", label: "金融IT/交易系统", detail: "核心交易系统、风控与财富管理平台等金融科技由计算机行业提供。" },
  { from: "通信", to: "计算机", kind: "supply", label: "网络/数据中心基础设施", detail: "运营商网络、数据中心与云计算基础设施支撑计算机与互联网服务。" },
  { from: "通信", to: "传媒", kind: "supply", label: "流量通道/广电网络", detail: "移动网络流量、宽带与广电网络是数字内容分发的基础通道。" },
  { from: "传媒", to: "商贸零售", kind: "supply", label: "广告/直播电商导流", detail: "广告营销、内容电商与直播带货为零售平台引流并促成交易。" },
  { from: "传媒", to: "社会服务", kind: "supply", label: "内容IP/品牌营销", detail: "影视、游戏与内容 IP 赋能文旅、教育与本地生活服务的获客与体验。" },

  // ---------- 医药 / 美容 / 消费制造 / 渠道 ----------
  { from: "环保", to: "公用事业", kind: "supply", label: "污水/固废处理服务", detail: "环境治理服务承接城市与工业的污水、固废与危废处理需求。" },
  { from: "医药生物", to: "美容护理", kind: "supply", label: "医美/生物活性原料", detail: "医疗美容服务与生物活性成分是美容护理的重要上游与交叉领域。" },
  { from: "医药生物", to: "商贸零售", kind: "supply", label: "药店零售渠道", detail: "连锁药店与医药电商是药品与器械的重要零售终端。" },
  { from: "轻工制造", to: "商贸零售", kind: "supply", label: "日用品/文娱/包装", detail: "文具、玩具、家居用品与快消包装通过零售与电商渠道触达消费者。" },
  { from: "家用电器", to: "商贸零售", kind: "supply", label: "家电零售渠道", detail: "家电通过连锁卖场与电商平台销售给消费者。" },
  { from: "食品饮料", to: "商贸零售", kind: "supply", label: "渠道分销", detail: "商超、便利店与电商平台是食品饮料的主要销售渠道。" },
  { from: "食品饮料", to: "社会服务", kind: "supply", label: "餐饮供应链/酒水", detail: "调味品、预制食材与酒水饮料供应餐饮与酒店渠道。" },
  { from: "纺织服饰", to: "商贸零售", kind: "supply", label: "品牌零售/电商", detail: "服装品牌通过线下门店与电商平台触达消费者。" },
  { from: "美容护理", to: "商贸零售", kind: "supply", label: "美妆电商/专柜", detail: "化妆品与个护品牌依赖电商、专柜与美妆集合店渠道。" },

  // ---------- 交运 / 汽车 / 建筑 / 地产 ----------
  { from: "交通运输", to: "煤炭", kind: "supply", label: "北煤南运通道", detail: "铁路、港口与航运承担煤炭长距离运输（如大秦铁路、北方港口下水煤）。" },
  { from: "交通运输", to: "钢铁", kind: "supply", label: "铁矿/钢材运输", detail: "铁矿石进口海运与钢材物流由航运港口与铁路公路完成。" },
  { from: "交通运输", to: "商贸零售", kind: "supply", label: "快递/物流履约", detail: "快递、仓储与配送网络支撑电商与零售履约。" },
  { from: "交通运输", to: "食品饮料", kind: "supply", label: "冷链/渠道配送", detail: "冷链运输与经销配送网络保障食品饮料触达终端。" },
  { from: "交通运输", to: "社会服务", kind: "supply", label: "出行客流", detail: "航空、铁路与公路客运承载旅游、商务出行客流。" },
  { from: "汽车", to: "交通运输", kind: "supply", label: "整车供给", detail: "客车、货车与乘用车供给公路客货运、网约车与物流车队。" },
  { from: "建筑装饰", to: "房地产", kind: "supply", label: "房屋建设/装修施工", detail: "房屋建设、装饰装修与机电安装施工将建材与设计落地为可交付的房屋。" },
  { from: "建筑装饰", to: "交通运输", kind: "supply", label: "基建施工", detail: "铁路、公路、港口、机场等基础设施建设由建筑装饰行业承担。" },
  { from: "房地产", to: "家用电器", kind: "demand", label: "竣工交付 → 家电需求", detail: "竣工交付后家电购置需求释放，地产是家电重要的后周期需求来源。" },
  { from: "房地产", to: "轻工制造", kind: "demand", label: "交付 → 家居需求", detail: "新房交付与二手翻新带动家具、家纺等家居用品消费。" },

  // ---------- 金融支持 ----------
  { from: "银行", to: "房地产", kind: "support", label: "开发贷/按揭", detail: "房地产开发贷与个人住房按揭贷款是地产供需两端的主要资金来源。" },
  { from: "银行", to: "建筑装饰", kind: "support", label: "基建配套融资", detail: "基建项目资本金与配套贷款支撑建筑装饰企业承接工程。" },
  { from: "非银金融", to: "汽车", kind: "support", label: "车险/汽车金融", detail: "车险、汽车消费信贷与经销商融资服务汽车销售与后市场。" },
  { from: "非银金融", to: "电力设备", kind: "support", label: "新能源融资/保荐", detail: "券商投行与产业基金为新能源企业提供 IPO、再融资与并购服务。" },
];

// ---------- 重点产业链（细化到申万二级，节点可下钻到对应标的） ----------

export interface ChainNode {
  id: string;
  label: string;
  sub?: string;
  col: number;
  /** 关联的申万一级 / 二级行业，用于“查看标的” */
  l1?: string;
  l2?: string;
  desc: string;
}

export interface ChainEdge {
  from: string;
  to: string;
  label?: string;
  kind?: EdgeKind;
}

export interface Chain {
  id: string;
  name: string;
  tagline: string;
  columns: string[];
  nodes: ChainNode[];
  edges: ChainEdge[];
  insights: { title: string; text: string }[];
}

export const CHAINS: Chain[] = [
  {
    id: "energy",
    name: "能源基础链",
    tagline: "能源是所有产业的基础",
    columns: ["一次能源", "能源转化", "高载能材料", "制造与算力", "终端用能"],
    nodes: [
      { id: "coal", label: "煤炭", sub: "动力煤·焦煤", col: 0, l1: "煤炭", desc: "一次能源压舱石：动力煤发电供热，焦煤经焦炭进入高炉炼铁，煤化工提供烯烃/合成氨等原料。" },
      { id: "oil", label: "石油石化", sub: "原油·天然气", col: 0, l1: "石油石化", desc: "交通燃料与石化原料的起点：炼化产出汽柴油/航煤与石脑油，后者裂解为塑料、橡胶、化纤。" },
      { id: "equip", label: "电力设备", sub: "光伏·风电·电池·电网", col: 1, l1: "电力设备", desc: "能源转化的装备制造：发电设备决定电源结构，电网设备决定电力输送能力，电池让电力可移动化。" },
      { id: "power", label: "电力", sub: "火电·水电·绿电", col: 1, l1: "公用事业", l2: "电力", desc: "所有工业的动力接口：火电提供基荷，电网把电力输配到千行百业；发电与电网设备来自电力设备。" },
      { id: "coke", label: "焦炭", sub: "炼焦", col: 1, l1: "煤炭", l2: "焦炭Ⅱ", desc: "炼焦煤高温干馏得到焦炭，是高炉炼铁的还原剂和燃料，也是“煤 → 钢”的桥梁。" },
      { id: "refining", label: "炼化", sub: "成品油·石化原料", col: 1, l1: "石油石化", l2: "炼化及贸易", desc: "原油炼制为成品油、石脑油与芳烃；成品油流向交通，石脑油流向基础化工。" },
      { id: "metals", label: "有色金属", sub: "电解铝·铜", col: 2, l1: "有色金属", desc: "高载能行业：电解铝与精炼铜耗电巨大，电价直接决定成本；同时向电力设备、汽车、电子提供基础金属。" },
      { id: "steel", label: "钢铁", sub: "焦炭·铁矿冶炼", col: 2, l1: "钢铁", desc: "长流程炼钢依赖焦炭与铁矿石；建筑、机械、汽车是主要下游。" },
      { id: "chem", label: "基础化工", sub: "煤化工·石化下游", col: 2, l1: "基础化工", desc: "把煤、油、气转化为塑料、橡胶、化纤、农化等材料，对用电与用能成本敏感。" },
      { id: "building", label: "建筑材料", sub: "水泥·玻璃", col: 2, l1: "建筑材料", desc: "水泥与玻璃窑炉是燃料大户，同时是建筑与汽车/光伏玻璃的上游。" },
      { id: "auto", label: "汽车", sub: "整车·零部件", col: 3, l1: "汽车", desc: "制造与出口的重要引擎：钢材、铝材、塑料、玻璃、轮胎、电池、芯片，一辆车层层拉动整条链。" },
      { id: "appliance", label: "家用电器", sub: "白电·黑电·小家电", col: 3, l1: "家用电器", desc: "居民用电终端，也受益于电力普及与消费升级。" },
      { id: "electronics", label: "电子", sub: "芯片·元件·面板", col: 3, l1: "电子", desc: "算力与智能化的硬件基础；晶圆制造与面板产线是高耗电、高精密制造。" },
      { id: "machinery", label: "机械设备", sub: "工程机械·通用设备", col: 3, l1: "机械设备", desc: "各行业的生产装备，电力与钢材是其主要投入。" },
      { id: "computing", label: "计算机", sub: "服务器·软件·IT", col: 3, l1: "计算机", desc: "算力与数字化的载体：数据中心需要稳定电力，软件反哺制造升级。" },
      { id: "transport", label: "交通运输", sub: "公路·航运·航空", col: 4, l1: "交通运输", desc: "成品油与电力驱动的终端用能大户，也是煤炭、铁矿石等大宗商品流转的血管。" },
    ],
    edges: [
      { from: "coal", to: "power", label: "动力煤发电供热", kind: "energy" },
      { from: "coal", to: "coke", label: "炼焦煤 → 焦炭", kind: "energy" },
      { from: "coal", to: "chem", label: "煤化工原料", kind: "energy" },
      { from: "coal", to: "building", label: "窑炉燃料", kind: "energy" },
      { from: "oil", to: "refining", label: "原油炼制", kind: "energy" },
      { from: "oil", to: "transport", label: "汽柴油/航煤", kind: "energy" },
      { from: "refining", to: "chem", label: "石脑油 → 塑料/化纤/橡胶" },
      { from: "refining", to: "transport", label: "成品油" },
      { from: "coke", to: "steel", label: "焦炭还原剂" },
      { from: "equip", to: "power", label: "发电与电网设备" },
      { from: "power", to: "metals", label: "电解铝/铜高耗电", kind: "energy" },
      { from: "power", to: "chem", label: "电石/合成氨高耗电", kind: "energy" },
      { from: "power", to: "steel", label: "电炉/轧钢用电", kind: "energy" },
      { from: "power", to: "computing", label: "数据中心与算力用电", kind: "energy" },
      { from: "metals", to: "equip", label: "铜铝锂 → 电缆·边框·电池" },
      { from: "metals", to: "auto", label: "铝轻量化/铜线束" },
      { from: "steel", to: "auto", label: "汽车板" },
      { from: "steel", to: "machinery", label: "装备用钢" },
      { from: "chem", to: "auto", label: "塑料/橡胶/化纤" },
      { from: "chem", to: "appliance", label: "塑料/涂料/制冷剂" },
      { from: "building", to: "auto", label: "玻璃原片 → 汽车玻璃" },
      { from: "equip", to: "auto", label: "电池/电机/电控" },
      { from: "electronics", to: "computing", label: "芯片/服务器" },
      { from: "electronics", to: "auto", label: "车载芯片/传感器" },
      { from: "machinery", to: "auto", label: "整车产线与零部件装备" },
      { from: "computing", to: "auto", label: "智驾软件" },
      { from: "auto", to: "transport", label: "车辆供给" },
    ],
    insights: [
      { title: "能源是一切产业的底价", text: "油价与电价通过运费、燃料、原材料与电力成本，传导到几乎所有行业的盈利。" },
      { title: "煤 → 电 → 铝/钢/化工", text: "最典型的高载能链条：动力煤保障火电，电力驱动电解铝、电石、合成氨与电炉钢。" },
      { title: "电力的“含绿量”取决于电力设备", text: "光伏、风电、储能电池与电网设备决定新能源替代节奏，电力设备是能源转型的卖铲人。" },
      { title: "油 → 炼化 → 化纤/塑料/橡胶", text: "石油石化既是交通燃料来源，也是汽车、家电、纺服用料的源头。" },
      { title: "算力也是能源问题", text: "数据中心与晶圆制造耗电大，稳定低价的电力供给是数字经济的硬约束。" },
    ],
  },
  {
    id: "auto",
    name: "汽车制造链",
    tagline: "造车 ⇒ 玻璃和轮胎",
    columns: ["资源与能源", "原材料", "零部件", "整车", "服务与后市场"],
    nodes: [
      { id: "oil", label: "石油石化", sub: "石脑油·化纤原料", col: 0, l1: "石油石化", desc: "石脑油裂解出乙烯、丙烯，是合成橡胶、塑料、化纤与涂料的源头；成品油则决定燃油车的用车成本。" },
      { id: "metals", label: "有色金属", sub: "铝·铜·镁·锂镍", col: 0, l1: "有色金属", desc: "铝镁合金用于车身与轮毂轻量化，铜用于线束与电机，锂镍钴是动力电池正极材料。" },
      { id: "steel", label: "钢铁", sub: "汽车板", col: 0, l1: "钢铁", desc: "冷轧汽车板、镀锌板与高强钢构成白车身与底盘冲压件。" },
      { id: "rubber", label: "橡胶", sub: "合成橡胶·炭黑", col: 1, l1: "基础化工", l2: "橡胶", desc: "轮胎的上游：顺丁橡胶、丁苯橡胶、天然橡胶与炭黑、钢丝帘线等。" },
      { id: "plastic", label: "塑料/化纤", sub: "内外饰·涂料", col: 1, l1: "基础化工", l2: "塑料", desc: "保险杠、仪表板等内外饰件与涂料、胶粘剂、座椅面料来自塑料与化纤。" },
      { id: "glass", label: "玻璃玻纤", sub: "浮法玻璃原片", col: 1, l1: "建筑材料", l2: "玻璃玻纤", desc: "浮法玻璃原片是汽车玻璃的上游；而汽车玻璃企业（如福耀玻璃）在申万分类中归入汽车零部件。" },
      { id: "battery", label: "电池", sub: "动力电池", col: 1, l1: "电力设备", l2: "电池", desc: "锂离子动力电池是新能源车成本最高的单一部件，上游依赖锂、镍、钴等能源金属与化工材料。" },
      { id: "chip", label: "半导体", sub: "车载芯片", col: 1, l1: "电子", l2: "半导体", desc: "MCU、功率半导体（IGBT/SiC）、传感器与智驾芯片，单车芯片价值量持续提升。" },
      { id: "parts", label: "汽车零部件", sub: "玻璃·轮胎·内外饰·三电·电子", col: 2, l1: "汽车", l2: "汽车零部件", desc: "申万二级“汽车零部件”既包含福耀玻璃等汽车玻璃企业，也包含玲珑轮胎等轮胎企业，以及内外饰、底盘、三电与汽车电子。点击查看全部零部件标的。" },
      { id: "pv", label: "乘用车", sub: "整车", col: 3, l1: "汽车", l2: "乘用车", desc: "轿车、SUV、MPV 等乘用车整车厂，是整条产业链的链主与订单源头。" },
      { id: "cv", label: "商用车", sub: "货车·客车", col: 3, l1: "汽车", l2: "商用车", desc: "重卡、轻卡、客车等商用车，与基建、物流和客运需求强相关。" },
      { id: "service", label: "汽车服务", sub: "经销·售后·出行", col: 4, l1: "汽车", l2: "汽车服务", desc: "整车经销、维修保养、二手车与出行服务，连接整车厂与终端用户。" },
      { id: "transport", label: "交通运输", sub: "公路客货运", col: 4, l1: "交通运输", desc: "汽车是公路货运、客运、网约车与物流车队的生产工具。" },
      { id: "insurance", label: "保险Ⅱ", sub: "车险·汽车金融", col: 4, l1: "非银金融", l2: "保险Ⅱ", desc: "车险与汽车消费信贷、经销商库存融资，服务汽车销售与后市场。" },
    ],
    edges: [
      { from: "oil", to: "rubber", label: "石脑油 → 合成橡胶" },
      { from: "oil", to: "plastic", label: "烯烃 → 塑料/化纤/涂料" },
      { from: "oil", to: "transport", label: "汽柴油 → 用车成本", kind: "energy" },
      { from: "metals", to: "parts", label: "铝/铜/镁 → 轻量化与线束" },
      { from: "steel", to: "parts", label: "汽车板 → 车身冲压件" },
      { from: "rubber", to: "parts", label: "合成橡胶 → 轮胎" },
      { from: "plastic", to: "parts", label: "塑料/化纤 → 内外饰与涂装" },
      { from: "glass", to: "parts", label: "浮法玻璃原片 → 汽车玻璃" },
      { from: "battery", to: "parts", label: "电池包 → 三电系统" },
      { from: "chip", to: "parts", label: "MCU/功率器件/传感器" },
      { from: "parts", to: "pv", label: "零部件配套整车" },
      { from: "parts", to: "cv", label: "零部件配套商用车" },
      { from: "pv", to: "service", label: "整车 → 经销/售后" },
      { from: "cv", to: "service", label: "整车 → 经销/售后" },
      { from: "service", to: "transport", label: "车辆 → 客运/货运/网约车" },
      { from: "insurance", to: "service", label: "车险与汽车金融", kind: "support" },
    ],
    insights: [
      { title: "整车厂是链主", text: "一款车包含上万个零部件，整车产销直接决定零部件与上游材料的订单。" },
      { title: "玻璃：整车 → 汽车玻璃 → 玻璃原片", text: "汽车玻璃企业（福耀玻璃等，申万归入汽车零部件）的上游，是建筑材料行业中的玻璃玻纤（浮法玻璃原片）。" },
      { title: "轮胎：整车 → 轮胎 → 合成橡胶", text: "轮胎企业（玲珑轮胎、赛轮轮胎等，申万同样归入汽车零部件）的上游，是基础化工中的橡胶与炭黑等原料。" },
      { title: "电动化重构价值量", text: "电池（电力设备）进入汽车零部件后，把需求传导到有色金属（锂、镍、钴、铜）与化工材料。" },
      { title: "智能化拉高芯片含量", text: "半导体与计算机（智驾软件）持续提升单车价值量，电子和计算机成为汽车链上越来越重要的角色。" },
      { title: "后市场与金融", text: "汽车服务（经销、售后、出行）与车险连接终端用户，平滑整车周期波动。" },
    ],
  },
  {
    id: "realestate",
    name: "地产周期链",
    tagline: "从资源到竣工交付的后周期",
    columns: ["资源", "材料", "施工装备", "开发", "后周期与服务"],
    nodes: [
      { id: "coal", label: "煤炭", sub: "窑炉燃料·炼焦煤", col: 0, l1: "煤炭", desc: "提供水泥/玻璃窑炉燃料与炼焦煤。" },
      { id: "metals", label: "有色金属", sub: "铝型材·铜管", col: 0, l1: "有色金属", desc: "铝型材、铜管铜线等建筑与装修材料。" },
      { id: "steel", label: "钢铁", sub: "螺纹钢·型钢", col: 1, l1: "钢铁", desc: "螺纹钢、线材与型钢用于房建与基建主体结构。" },
      { id: "cement", label: "水泥", sub: "水泥·混凝土", col: 1, l1: "建筑材料", l2: "水泥", desc: "水泥与商品混凝土是土建施工的基础材料，上游为煤炭与石灰石。" },
      { id: "glass", label: "玻璃玻纤", sub: "建筑玻璃", col: 1, l1: "建筑材料", l2: "玻璃玻纤", desc: "建筑玻璃、节能玻璃与门窗玻璃原片。" },
      { id: "decor", label: "装修建材", sub: "防水·涂料·管材", col: 1, l1: "建筑材料", l2: "装修建材", desc: "防水材料、建筑涂料、塑料管材、瓷砖与五金，主要发生在竣工装修阶段。" },
      { id: "excavator", label: "工程机械", sub: "挖机·起重机·混凝土机械", col: 1, l1: "机械设备", l2: "工程机械", desc: "挖掘机、起重机、混凝土机械直接服务新开工与基建施工。" },
      { id: "construction", label: "建筑装饰", sub: "房建·基建·专业工程", col: 2, l1: "建筑装饰", desc: "施工组织者：把钢铁、水泥、玻璃、装修建材与工程机械落地为可交付的建筑。" },
      { id: "developer", label: "房地产开发", sub: "开发·销售·交付", col: 3, l1: "房地产", l2: "房地产开发", desc: "地产链的核心：新开工拉动上游材料与施工，竣工交付则驱动后周期的家电与家居。" },
      { id: "appliance", label: "家用电器", sub: "竣工后周期", col: 4, l1: "家用电器", desc: "竣工交付后的家电购置需求，使家电与地产形成后周期关联。" },
      { id: "furniture", label: "家居用品", sub: "家具·家纺", col: 4, l1: "轻工制造", l2: "家居用品", desc: "新房交付与二手翻新带动家具、家纺与家居用品消费。" },
      { id: "service", label: "房地产服务", sub: "物业·销售代理", col: 4, l1: "房地产", l2: "房地产服务", desc: "物业管理、销售代理与经纪服务，存量时代重要性上升。" },
      { id: "bank", label: "银行", sub: "开发贷·按揭", col: 4, l1: "银行", l2: "银行Ⅱ", desc: "开发贷影响供给端开工，按揭贷款影响需求端销售，是地产链的资金放大器。" },
    ],
    edges: [
      { from: "coal", to: "cement", label: "窑炉燃料", kind: "energy" },
      { from: "coal", to: "steel", label: "焦煤 → 焦炭", kind: "energy" },
      { from: "metals", to: "decor", label: "铝型材/铜管/五金" },
      { from: "steel", to: "construction", label: "螺纹钢/型钢 → 主体结构" },
      { from: "cement", to: "construction", label: "水泥/混凝土 → 土建" },
      { from: "glass", to: "construction", label: "建筑玻璃/门窗" },
      { from: "decor", to: "construction", label: "防水/涂料/管材 → 装修" },
      { from: "excavator", to: "construction", label: "施工机械" },
      { from: "construction", to: "developer", label: "施工 → 竣工交付" },
      { from: "developer", to: "appliance", label: "竣工 → 家电购置（后周期）", kind: "demand" },
      { from: "developer", to: "furniture", label: "交付 → 家居消费（后周期）", kind: "demand" },
      { from: "developer", to: "service", label: "销售/交付 → 物业服务" },
      { from: "bank", to: "developer", label: "开发贷/按揭", kind: "support" },
    ],
    insights: [
      { title: "地产链自上而下传导", text: "资源（煤炭/有色）→ 材料（钢铁/水泥/玻璃/装修建材）→ 施工（建筑装饰、工程机械）→ 开发（房地产）→ 后周期（家电、家居、物业）。" },
      { title: "后周期属性", text: "家电与家居的需求发生在竣工交付之后，因此它们对地产的响应滞后于销售与新开工。" },
      { title: "银行是放大器", text: "开发贷决定供给端开工，按揭贷款决定需求端销售，信贷松紧左右整条地产链的景气度。" },
      { title: "区域分化", text: "地产链地域属性强，人口流入、城市更新与改善型需求带来结构性机会。" },
    ],
  },
  {
    id: "tech",
    name: "半导体算力链",
    tagline: "从电子化学品到 AI 应用",
    columns: ["材料与能源", "器件与制造", "设备与系统", "软件与网络", "应用终端"],
    nodes: [
      { id: "metals", label: "有色金属", sub: "靶材·铜互连·稀土", col: 0, l1: "有色金属", desc: "高纯溅射靶材、铜互连材料与稀土永磁。" },
      { id: "echem", label: "电子化学品Ⅱ", sub: "光刻胶·电子特气·湿化学品", col: 0, l1: "电子", l2: "电子化学品Ⅱ", desc: "半导体与面板制造的关键耗材；在申万 2021 分类中，电子化学品Ⅱ 归入电子一级行业，上游原料来自基础化工。" },
      { id: "power", label: "电力", sub: "晶圆厂·数据中心供电", col: 0, l1: "公用事业", l2: "电力", desc: "晶圆制造与数据中心需要长期稳定的电力供应。" },
      { id: "semi", label: "半导体", sub: "设计·制造·封测·设备", col: 1, l1: "电子", l2: "半导体", desc: "电子工业的粮食：芯片设计、晶圆制造、封装测试与半导体设备/材料均归属于此。" },
      { id: "comp", label: "元件", sub: "PCB·被动元件·连接器", col: 1, l1: "电子", l2: "元件", desc: "PCB、电容电阻电感与连接器等基础电子元件。" },
      { id: "optics", label: "光学光电子", sub: "面板·镜头·LED", col: 1, l1: "电子", l2: "光学光电子", desc: "显示面板、光学镜头、LED 与激光雷达等光电器件。" },
      { id: "hw", label: "计算机设备", sub: "服务器·PC·存储", col: 2, l1: "计算机", l2: "计算机设备", desc: "服务器、PC 与存储设备，承载 CPU/GPU 算力。" },
      { id: "commdev", label: "通信设备", sub: "光模块·交换机·基站", col: 2, l1: "通信", l2: "通信设备", desc: "光模块、交换机、路由器与基站，构成算力网络的数据通道。" },
      { id: "software", label: "软件开发", sub: "操作系统·应用·AI", col: 3, l1: "计算机", l2: "软件开发", desc: "基础软件、应用软件与 AI 大模型，向汽车、军工、传媒、金融输出能力。" },
      { id: "itservice", label: "IT服务Ⅱ", sub: "云·数据中心·集成", col: 3, l1: "计算机", l2: "IT服务Ⅱ", desc: "云计算、数据中心运营与系统集成，把硬件算力变为可用的服务。" },
      { id: "commsvc", label: "通信服务", sub: "运营商·数据中心", col: 3, l1: "通信", l2: "通信服务", desc: "运营商网络与数据中心，提供连接与算力基础设施。" },
      { id: "auto", label: "汽车", sub: "智能驾驶·座舱", col: 4, l1: "汽车", desc: "智能驾驶与智能座舱是芯片、光学与软件的重要应用终端。" },
      { id: "appliance", label: "家用电器", sub: "智能家电·显示", col: 4, l1: "家用电器", desc: "智能家电与显示面板的下游应用。" },
      { id: "defense", label: "国防军工", sub: "军工电子·雷达", col: 4, l1: "国防军工", desc: "雷达、导航与军用电子是半导体与软件的高端应用。" },
      { id: "media", label: "传媒", sub: "游戏·数字内容·AI应用", col: 4, l1: "传媒", desc: "游戏、影视与数字内容是算力与 AI 应用的重要变现场景。" },
    ],
    edges: [
      { from: "metals", to: "semi", label: "靶材/铜互连/稀土" },
      { from: "echem", to: "semi", label: "光刻胶/电子特气/湿化学品" },
      { from: "power", to: "semi", label: "晶圆制造稳定供电", kind: "energy" },
      { from: "power", to: "itservice", label: "数据中心用电", kind: "energy" },
      { from: "semi", to: "hw", label: "CPU/GPU/存储芯片" },
      { from: "semi", to: "commdev", label: "光模块芯片/射频芯片" },
      { from: "comp", to: "hw", label: "PCB/被动元件/连接器" },
      { from: "optics", to: "auto", label: "车载摄像头/激光雷达/屏幕" },
      { from: "optics", to: "appliance", label: "显示面板" },
      { from: "optics", to: "defense", label: "红外/光电探测" },
      { from: "hw", to: "software", label: "算力承载" },
      { from: "commdev", to: "commsvc", label: "基站/光模块/交换机" },
      { from: "commdev", to: "hw", label: "数据中心网络设备" },
      { from: "commsvc", to: "media", label: "流量与连接" },
      { from: "software", to: "auto", label: "智能驾驶/座舱软件" },
      { from: "software", to: "defense", label: "军工信息化" },
      { from: "software", to: "media", label: "AI 与游戏引擎" },
      { from: "itservice", to: "media", label: "云基础设施" },
      { from: "semi", to: "auto", label: "车载芯片" },
      { from: "semi", to: "defense", label: "军工芯片" },
    ],
    insights: [
      { title: "半导体是“电子工业的粮食”", text: "上游材料包括电子化学品Ⅱ（光刻胶、电子特气、湿电子化学品，申万归入电子一级行业）与有色金属（靶材、铜互连），电力和洁净厂房是稳定生产的硬约束。" },
      { title: "算力链路", text: "芯片（电子）→ 服务器与网络设备（计算机设备/通信设备）→ 数据中心与云（通信服务/IT服务）→ AI 与数字内容（软件开发/传媒）。" },
      { title: "软件定义硬件", text: "软件开发（工业软件、智驾、AI 应用）与通信服务为汽车、家电、军工和传媒持续提升附加值。" },
      { title: "光电器件跨链应用", text: "面板、镜头、激光雷达等光学光电子是汽车智能化、家电显示升级与国防光电探测的共同供给方。" },
    ],
  },
];

// 开发期校验：所有关系边/产业链引用的申万一级、二级名称必须存在于数据集中
function assertRelations() {
  const l1Set = new Set(L1_NAMES);
  const l2Set = new Set(L2_NAMES);
  for (const col of OVERVIEW_COLUMNS) {
    for (const name of col.industries) if (!l1Set.has(name)) throw new Error(`OVERVIEW_COLUMNS 未知名: ${name}`);
  }
  for (const name of L1_NAMES) {
    if (!L1_INFO[name]) throw new Error(`缺少 L1_INFO: ${name}`);
  }
  for (const e of L1_EDGES) {
    if (!l1Set.has(e.from) || !l1Set.has(e.to)) throw new Error(`L1_EDGES 未知行业: ${e.from} -> ${e.to}`);
  }
  for (const chain of CHAINS) {
    for (const n of chain.nodes) {
      if (n.l1 && !l1Set.has(n.l1)) throw new Error(`CHAIN ${chain.id} 未知 l1: ${n.l1}`);
      if (n.l2 && !l2Set.has(n.l2)) throw new Error(`CHAIN ${chain.id} 未知 l2: ${n.l2}`);
      if (n.l2 && n.l1 && L1_NAMES[L2_L1[L2_NAMES.indexOf(n.l2)]] !== n.l1) {
        throw new Error(`CHAIN ${chain.id} l2 与 l1 不匹配: ${n.l2} / ${n.l1}`);
      }
    }
    const ids = new Set(chain.nodes.map((n) => n.id));
    for (const e of chain.edges) {
      if (!ids.has(e.from) || !ids.has(e.to)) throw new Error(`CHAIN ${chain.id} 未知端点: ${e.from} -> ${e.to}`);
    }
  }
}
assertRelations();
