import type { BossArchetype, EnemyKind, SpiritId, SynergyKind } from '../types/game.ts';
import { PALETTE } from './palette.ts';

export interface SpiritCodexMeta {
  tierDetails: [string, string, string];
  recommendedCombos: string[];
}

export const SPIRIT_CODEX_META: Record<SpiritId, SpiritCodexMeta> = {
  // ==================== 既有 12 枚 ====================
  celadon_sword: {
    tierDetails: [
      '发射 {1} 道 [追踪] [剑气]，可 [穿透] {1} 名墨妖',
      '[齐射] {2} 道 [追踪] [剑气]，可 [穿透] {2} 名墨妖',
      '[齐射] {3} 道高伤仙剑，可 [穿透] {3} 名墨妖',
    ],
    recommendedCombos: [
      '与 [回旋剑符] / [星轨光翼] 拼 [剑宗] ②~⑤ 件套，触发 [万剑归宗]',
      '搭配 [寒晶折镜] 穿镜 [折射] 一剑化多束，或同环 {180°} 凑 [对角连携]',
    ],
  },
  cinnabar_spring: {
    tierDetails: [
      '向四周喷涌 {6} 枚环形 [朱砂星雨] 清群',
      '向四周喷涌 {9} 枚高伤 [朱砂星雨]，覆盖更密',
      '向四周喷涌 {12} 枚烈焰星雨，瞬间清扫墨点潮',
    ],
    recommendedCombos: [
      '与 [炽焰星轮] / [离火玄凰] 凑 [流火] ②~⑤ 件套，触发 [灼墨] 殉燃',
      '与 [剑宗] 跨环逆向 [快交] 触发 [炎龙剑气] 横扫',
    ],
  },
  meteor_pivot: {
    tierDetails: [
      '抛出 {1} 颗锁敌 [流星]，落地 [引爆] {46} 半径 [震荡]',
      '强化 [流星] 爆发伤害，落地 [引爆] {62} 半径范围伤',
      '每次 [齐射] {2} 颗弧形 [流星]，落地 [引爆] {78} 超大范围',
    ],
    recommendedCombos: [
      '[流火] + [攻伐] 双标签核心，极易与 [玄冰光环] 跨环 [快交] 引爆 [寒焰蒸爆]',
      '配合 [太极阴核] [牵引] 聚怪后砸落 [流星]，范围收益翻倍',
    ],
  },
  flame_wheel: {
    tierDetails: [
      '挥出宽幅炽焰 [月刃]，[穿透] {5} 名墨妖横扫路径',
      '放宽 [月刃] 覆盖幅面，[穿透] {6} 名墨妖重创敌阵',
      '每次挥出 [双月] 炽焰巨刃，[穿透] {7} 名墨妖清屏',
    ],
    recommendedCombos: [
      '穿射 [寒晶折镜] 可将宽幅 [月刃] [折射] 分裂并附 [玄冰] [减速]',
      '配 [护体] 器灵激活 [流火护天]，并在 [四象圣方] 顶角打出高额清屏',
    ],
  },
  frost_halo: {
    tierDetails: [
      '扩散 {135} 半径 [玄冰] 六棱阵，[减速] {42%} 持续 {2.4s}',
      '扩散 {170} 半径 [玄冰] 六棱阵，[减速] {54%} 持续 {3.0s}',
      '扩散 {210} 半径极寒 [霜环]，[减速] {64%} 持续 {3.8s}',
    ],
    recommendedCombos: [
      '与 [紫霄雷印] / [伏雷镇杵] 触发 [冰雷碎爆] 与跨环 [碎冰链雷]',
      '与 [玄盾法印] / [寒晶折镜] 凑 [玄冰] ③ 件套开启极寒脆裂斩杀',
    ],
  },
  taiji_yin: {
    tierDetails: [
      '{155} 半径太阴漩涡，温和 [牵引] 并施加 {44%} [减速]',
      '{190} 半径强力漩涡，大幅 [牵引] 聚怪并延迟突进',
      '{225} 半径超大太阴涡流，牢牢锁控整片墨潮',
    ],
    recommendedCombos: [
      '配 [太极阳核] 激活 [阴阳合璧]，跨环 [快交] 触发聚怪+延时 [太极震荡]',
      '搭 [墨毒幽莲] 或 [流星灵枢]，将妖潮拉成一团集中收割',
    ],
  },
  taiji_yang: {
    tierDetails: [
      '{155} 半径太阳金波，[击退] 墨妖并施加 {+28%} [易伤]',
      '{190} 半径强效金波，强力 [击退] 并施加 {+42%} [易伤]',
      '{225} 半径烈阳震波，重度 [击退] 并施加 {+58%} [易伤]',
    ],
    recommendedCombos: [
      '配 [太极阴核] / [虚镜幻灵] 速凑 [太极] ③~⑤ 件套触发混元无极',
      '高额 [易伤] 可成倍放大 [阵眼天雷] 与 [紫冥灵钟] 斩首首领爆发',
    ],
  },
  violet_thunder: {
    tierDetails: [
      '降下 [紫霄雷] 在 {3} 名墨妖间高速连锁弹射',
      '[紫霄雷] 弹射增至 {5} 名目标，单跳威力大涨',
      '[紫霄雷] 弹射增至 {7} 名目标，满屏紫电清场',
    ],
    recommendedCombos: [
      '与 [紫冥灵钟] 联手，让听雷域蓄满高额雷伤后二次 [鸣钟] 震爆',
      '与 [玄冰] 跨环 [快交] 触发 [碎冰链雷]，[锁轨] 可持续麻痹首领',
    ],
  },
  star_wing: {
    tierDetails: [
      '同环左右相邻器灵 [提速] {+28%}，并发射双羽灵矢',
      '同环左右相邻器灵 [提速] {+45%}，灵矢附带 [穿透]',
      '同环左右相邻器灵 [提速] {+65%}，大幅缩短主力冷却',
    ],
    recommendedCombos: [
      '天生契合 [邻位连珠] 阵法，夹在两枚高阶主力之间收益最大化',
      '同时拥有 [剑宗] 与 [灵枢] 双标签，极易撑起多套装联动',
    ],
  },
  aegis_seal: {
    tierDetails: [
      '展开旋转弧盾挡怪反伤，周期为 [阵眼] 补充 {+5} [护盾]',
      '加宽盾弧范围与撞击反伤，周期补充 {+10} [护盾]',
      '超宽仙器盾弧稳固防线，周期补充 {+18} 厚实 [护盾]',
    ],
    recommendedCombos: [
      '兼具 [玄冰] 与 [护体] 双标签，既能拼 [玄冰] 套装也能撑 [护体] 反震',
      '与 [攻伐] 器灵跨环 [锁轨] 可构筑持续旋转剑盾壁垒',
    ],
  },
  lotus_plate: {
    tierDetails: [
      '周期为 [阵眼] [回血] {+3}，并荡出 {125} 半径 [净墨] 涟漪',
      '周期为 [阵眼] [回血] {+6}，并荡出 {160} 半径 [净墨] 涟漪',
      '周期为 [阵眼] [回血] {+11}，并荡出 {200} 半径大范围清墨',
    ],
    recommendedCombos: [
      '与 [翠竹灵障] / [墨毒幽莲] 凑 [青木] ③ 件套，每次 [回血] 自动迸射毒刺',
      '无尽高层稳血核心，搭 [流火] 器灵形成双续航体系',
    ],
  },
  tri_instrument: {
    tierDetails: [
      '全场几何 [共鸣] 伤害增幅 {+30%}，释放 {1} 枚范围聚灵光球',
      '全场几何 [共鸣] 伤害增幅 {+55%}，[齐射] {2} 枚聚灵光球',
      '全场几何 [共鸣] 伤害增幅 {+85%}，[齐射] {3} 枚聚灵光球',
    ],
    recommendedCombos: [
      '几何阵法终极放大器：同时增益 [邻位连珠] [对角连携] [三才六合] [四象圣方] 与 [多环交汇]',
      '兼具 [太极] + [灵枢] 标签，搭 [虚镜幻灵] 轻松点亮高阶套装',
    ],
  },

  // ==================== 新增 8 枚机制器灵 ====================
  return_talisman: {
    tierDetails: [
      '掷出 {1} 枚 [穿透] 剑符，至最远点分裂 {2} 枚返程小符飞回当前槽位',
      '强化剑符与扇区扫切，折返分裂增至 {4} 枚返程青符',
      '齐掷双旋金符，折返裂出 {6} 枚金符随环横扫半图',
    ],
    recommendedCombos: [
      '3 费低费 [剑宗] + [攻伐] 开局利器，轻松与 [青瓷飞剑] 凑出 [剑宗] ② 件套',
      '放于内环高速旋转时，返程剑符会拉出大弧度扇形切割带',
    ],
  },
  ink_lotus: {
    tierDetails: [
      '抛洒 {2} 枚 [追踪] 毒瓣叠加 [墨毒] 与 [蚀甲]，宿主阵亡莲爆传染毒素',
      '齐抛 {3} 枚高毒灵瓣，加深 [蚀甲] 并扩大阵亡莲爆传染范围',
      '齐抛 {4} 枚幽莲毒瓣，宿主阵亡引发大范围二次连锁盛放',
    ],
    recommendedCombos: [
      '3 费 [青木] + [控场] 核心，搭配 [翠竹灵障] 立刻点亮 [青木] ② 件套',
      '[蚀甲] 削弱护甲后极度契合高频率 [飞剑] 与 [朱砂星雨] 输出',
    ],
  },
  bamboo_ward: {
    tierDetails: [
      '升起 {2} 节物理 [竹篱] 滞留并弹反冲锋墨箭，周期凝露赐 [护盾] 与 [回血]',
      '延展为 {3} 节青玉竹屏，阻拦更多近敌并提升护盾与回血量',
      '化作 {4} 节宽幅玉竹屏风，自带荆棘反伤稳守阵环防线',
    ],
    recommendedCombos: [
      '3 费 [青木] + [护体] 前排基石，专克高速冲锋墨箭',
      '搭配 [青莲阵盘] 触发 [青木] ③ 件套，凝露回盾同时向外迸射毒刺',
    ],
  },
  thunder_pillar: {
    tierDetails: [
      '周期赐予 [雷铠] [护盾]，受击或近敌闯入反劈 {3} 跳 [紫霄雷] 与麻痹',
      '加厚 [雷铠] 护盾，反劈链雷增至 {5} 跳并延长麻痹眩晕时间',
      '反劈 {7} 跳金紫天雷，同时爆发近身震退驱散贴脸妖潮',
    ],
    recommendedCombos: [
      '4 费 [紫雷] + [护体] 反伤核心，搭 [紫霄雷印] 秒凑 [紫雷] ② 件套',
      '反劈雷伤可被 [紫冥灵钟] 听雷域实时蓄录，打出双重连锁爆发',
    ],
  },
  frost_prism: {
    tierDetails: [
      '外侧展开六棱冰镜，友方穿镜弹道 [折射] {1} 分 {2} 束并附 [玄冰] [减速]',
      '放宽冰镜弧度并提升 [折射] 弹道伤害，延长寒冰减速持续',
      '化作双面八棱镜幕，任何穿镜友方弹道当场 {1} 分 {3} 寒晶分束',
    ],
    recommendedCombos: [
      '置于中环或外环，专门承接内环 [青瓷飞剑] / [回旋剑符] / [炽焰星轮] 的弹道进行裂变',
      '拥有 [玄冰] + [灵枢] 双标签，既增弹幕密度又全阵 [提速]',
    ],
  },
  spirit_bell: {
    tierDetails: [
      '展开听雷域蓄录雷伤与 [共鸣] 伤，周期 [鸣钟] 释放 {35%} 蓄能二段音波爆',
      '扩大听雷域半径，[鸣钟] 蓄能转化率提升至 {50%} 并附 [感电]',
      '[鸣钟] 转化率飙升至 {68%}，化作三叠震魂连响引爆域内全部 [感电] 目标',
    ],
    recommendedCombos: [
      '[紫霄雷印] + [伏雷镇杵] + [紫冥灵钟] 铁三角，雷伤经听雷域二次放大清屏',
      '搭配 [三环交汇] 与 [对角连携] 等高频几何共鸣同样能极速充能',
    ],
  },
  flame_phoenix: {
    tierDetails: [
      '召唤 [火凰] 逆向绕环巡航拉出 [灼墨] 火墙，掠过友灵缩减冷却并赐盾',
      '加宽火凰焚翼与火墙持续时间；低血时自动触发浴火涅槃清场回血',
      '化作双凰对角同舞，两凰错身瞬间直接引发大范围涅槃爆燃',
    ],
    recommendedCombos: [
      '6 费 [流火] + [护体] 传说核心，逆向绕环持续给全环器灵刷冷却',
      '搭配 [流火] ③ 件套 [炎爆殉燃]，火墙所过之处连环爆破',
    ],
  },
  mirror_phantom: {
    tierDetails: [
      '自动 [镜像] 复制同环 {180°} 对角器灵技能以 {75%} 威力独立施法（不递归）',
      '提升 [镜像] 复制威力至 {100%}，天然与对角器灵形成 [对角连携] 激光',
      '以 {120%} 威力复制对角核心，且同步兼映右侧相邻友灵双影齐施',
    ],
    recommendedCombos: [
      '放在 6 费主力（如 [流星灵枢] / [紫霄雷印] / [离火玄凰]）的同环 {180°} 正对面收益爆炸',
      '[太极] + [灵枢] 双标签万能拼图，轻松点亮 [太极] 与 [灵枢] 高阶套装',
    ],
  },
};

export const GEOMETRIC_SYNERGY_KINDS: SynergyKind[] = [
  'alignment',
  'opposition',
  'triad',
  'quadrant',
  'hexagram',
  'bagua',
];

export const ELEMENTAL_SYNERGY_KINDS: SynergyKind[] = [
  'sword_array',
  'frost_thunder',
  'flame_guard',
  'taiji',
];

export const SYNERGY_CODEX_RICH_DESC: Record<SynergyKind, string> = {
  alignment: '相邻两环转至同径触发 [快交] / [锁轨]，三环齐聚绽放 {6} 大三环终极法术。',
  opposition: '同环 {180°} 相对双位织出持续 [激光] 光丝，从 {1} 对递增至八方天罗。',
  triad: '中环 {3} 位即亮 [三才小阵]（正 {120°} 额外 {+25%}），{4~5} 位升为五星拱中。',
  quadrant: '内环或外环 {90°} 组达 {3/4} 即亮残缺四象，补齐 {4/4} 爆发完整 [四方震波]。',
  hexagram: '中环 {6/6} 全满绽放旋转六芒星阵，周期向全图 [齐射] 高伤 [星芒飞剑]。',
  bagua: '外环 {4/6/8} 位三阶递增，点亮四卦、六爻至八卦周天，全阵 [提速] 并降金雷。',
  sword_array: '[剑宗] 阶梯套装与攻伐集群联动，[阵眼] 定期齐发 {6~10} 柄 [追踪] [飞剑]。',
  frost_thunder: '[玄冰] 与 [紫雷] 联动，雷击 [减速] 墨妖立刻 [引爆] [冰雷碎爆] 链雷。',
  flame_guard: '[流火] 与 [护体] 联动，点亮 [流火] 护盾拖尾并周期为 [阵眼] [回血]。',
  taiji: '[太极] 流派与阴阳双核激活阵眼太极图，交替施放 [太阴聚涡] 与 [太阳震爆]。',
};

export interface GlossaryEntry {
  keyword: string;
  desc: string;
}

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  { keyword: '阵眼天雷', desc: '战斗中的主动技能，充能满后点击阵面或按 {Space} 召唤落雷重创敌群，并为附近器灵 [提速]。' },
  { keyword: '快交', desc: '相邻两环反向旋转时，两枚器灵擦肩同径瞬间触发的 {10} 组高爆发双环瞬交反应。' },
  { keyword: '锁轨', desc: '相邻两环同向旋转时，两枚器灵进入 {1.5~2.4s} 并肩光桥，每 {0.42s} 持续径向集火或撑盾。' },
  { keyword: '回旋', desc: '回旋剑符专属机制：剑符飞至最远点后分裂为多枚小符折返追回旋转中的原槽位，扫切大扇区。' },
  { keyword: '墨毒', desc: '持续腐蚀墨妖生命的剧毒叠层，宿主阵亡时可由墨毒幽莲引爆传染给周围敌人。' },
  { keyword: '蚀甲', desc: '随 [墨毒] 叠加削减目标护甲，让高频飞剑与范围弹幕能打穿高甲墨盾兵与首领。' },
  { keyword: '竹篱', desc: '翠竹灵障在环弧升起的物理青竹屏障，可直接滞留并弹反高速冲锋墨箭。' },
  { keyword: '雷铠', desc: '伏雷镇杵赐予的带电护盾，阵眼受击或近敌闯入警戒圈时自动反劈连锁 [紫霄雷]。' },
  { keyword: '折射', desc: '寒晶折镜核心机制：任意穿过冰镜的友方弹道立刻 {1} 分 {2~3} 束并附加 [玄冰] [减速]。' },
  { keyword: '鸣钟', desc: '紫冥灵钟将听雷域内蓄录的雷伤与 [共鸣] 伤按比例转化为全范围二段音波震爆。' },
  { keyword: '火凰', desc: '离火玄凰常驻逆向绕环巡航的火灵，沿途留 [灼墨] 火墙并给掠过的友灵缩减冷却。' },
  { keyword: '镜像', desc: '虚镜幻灵自动复制同环 {180°} 对角器灵的技能独立施法（防递归），双倍放大核心输出。' },
  { keyword: '灼墨', desc: '流火流派附加的持续火伤，配合流火 ③ 件套在敌人阵亡时引发烈焰殉燃传染。' },
  { keyword: '冻结', desc: '玄冰高阶强控状态，令受影响的墨妖完全定身停止移动与冲锋。' },
  { keyword: '紫霄雷', desc: '可在多名墨妖之间高速弹射的连锁雷电，命中被 [减速] 的敌人可引爆 [冰雷碎爆]。' },
  { keyword: '玄冰', desc: '以六角霜环覆盖周围敌群的寒冰之力，兼顾范围伤害与大面积 [减速] 控场。' },
  { keyword: '减速', desc: '大幅降低墨妖移速，延长其留在阵环火力网与 [激光] 路径上的受击时间。' },
  { keyword: '引爆', desc: '命中目标或触发元素联动时产生范围爆破，对周围所有墨妖同时造成高额群伤。' },
  { keyword: '流火', desc: '附着在 [旋转护盾] 上的炽热火焰，触碰墨妖持续迸发灼伤火星并温养 [阵眼]。' },
  { keyword: '流星', desc: '带弧线追踪的高爆发坠星弹道，落地造成范围 [震荡] 伤害，专克密集妖潮。' },
  { keyword: '激光', desc: '由 [对角连携] 在同环相对双位间织出的高能丝线，持续切割所有穿过的墨妖。' },
  { keyword: '追踪', desc: '弹道自动转向锁定附近墨妖，无需手动瞄准即可稳定命中高速冲锋墨箭。' },
  { keyword: '穿透', desc: '弹道命中首名墨妖后不会立刻消失，可继续贯穿后排多名敌人。' },
  { keyword: '月刃', desc: '宽幅弧形横扫斩击，拥有极高 [穿透] 次数，一次挥击可清扫整条路径。' },
  { keyword: '击退', desc: '将逼近 [阵眼] 的墨妖向外推离，对普通妖潮效果显著，亦可小幅逼退首领。' },
  { keyword: '易伤', desc: '令受影响的墨妖在持续时间内承受更高倍率的全部伤害，是斩杀首领利器。' },
  { keyword: '牵引', desc: '以漩涡之力把分散墨妖向中心拉拢聚集，方便范围器灵与 [阵眼天雷] 一网打尽。' },
  { keyword: '护盾', desc: '包裹在 [阵眼] 外层的额外防护值，受击时优先抵扣 [护盾] 保护血量。' },
  { keyword: '回血', desc: '恢复 [阵眼] 已损失的血量，在无尽高层对抗消耗战中至关重要。' },
  { keyword: '净墨', desc: '青莲阵盘荡出的涤荡波纹，在为 [阵眼] [回血] 的同时清除近身小怪。' },
  { keyword: '提速', desc: '加快器灵施法频率（缩短冷却），单位时间内打出更多弹幕与控场技能。' },
  { keyword: '三合一', desc: '凑齐 {3} 个同名同阶器灵自动免费合成为更高一阶，比直接花 [灵石] 升阶更省钱且返 {+1} 石。' },
  { keyword: '升阶', desc: '器灵分为一阶、二阶、[三阶仙器]；套装计件规则为 Ⅰ/Ⅱ 阶计 {1} 件、Ⅲ 阶计 {2} 件。' },
  { keyword: '共鸣', desc: '涵盖六大流派、四大职能阶梯套装，以及六大可拆拼几何阵法与跨环交会。' },
  { keyword: '道韵', desc: '每局结算自动获得的永久修行货币，用于在「道韵修行」中永久强化全阵能力。' },
];

// ==================== 妖潮图鉴（10 种妖物 + 3 大机制首领） ====================

export interface EnemyCodexEntry {
  id: string;
  kind: EnemyKind;
  bossArchetype?: BossArchetype;
  name: string;
  tag: string;
  accentColor: string;
  threat: '低' | '中' | '高' | '奇珍' | '首领';
  rewardText: string;
  mechanicDesc: string;
  counterTip: string;
}

export const ENEMY_CODEX_ORDER: EnemyKind[] = [
  'wisp',
  'spear',
  'ward',
  'splitter',
  'healer',
  'shielder',
  'blinker',
  'bomber',
  'treasure',
  'boss',
];

export const ENEMY_CODEX_META: Record<EnemyKind, EnemyCodexEntry> = {
  wisp: {
    id: 'wisp',
    kind: 'wisp',
    name: '墨点游魂',
    tag: '成群',
    accentColor: PALETTE.ink,
    threat: '低',
    rewardText: '+1 灵石',
    mechanicDesc: '成群渗入纸面的基础墨妖，单只血薄但汇成墨潮极易消耗阵眼。',
    counterTip: '以 [朱砂涌泉]、[回旋剑符] 或 [对角连携] [激光] 高效清扫。',
  },
  spear: {
    id: 'spear',
    kind: 'spear',
    name: '赤羽墨箭',
    tag: '突刺',
    accentColor: PALETTE.cinnabar,
    threat: '中',
    rewardText: '+2 灵石',
    mechanicDesc: '逼近外环后蓄力 {0.55s} 高速直刺阵眼；在蓄力或冲锋瞬间将其打断/击杀触发「破锋！」。',
    counterTip: '[翠竹灵障] [竹篱] 可当场弹反冲锋，亦可用 [追踪] [剑气] 提前点杀。',
  },
  ward: {
    id: 'ward',
    kind: 'ward',
    name: '玄甲镇碑',
    tag: '重甲',
    accentColor: '#4c4945',
    threat: '中',
    rewardText: '+3 灵石',
    mechanicDesc: '身负厚甲且极难 [击退] 的古墨石碑，顶在前排吸收大量低伤弹幕。',
    counterTip: '利用 [墨毒幽莲] [蚀甲]、[太极阳核] [易伤] 或高伤 [流星] 破甲击碎。',
  },
  splitter: {
    id: 'splitter',
    kind: 'splitter',
    name: '子母墨茧',
    tag: '分裂',
    accentColor: '#6d4fa1',
    threat: '中',
    rewardText: '+3 灵石',
    mechanicDesc: '被击破瞬间立刻裂出 {3} 只迅捷小墨蛉直扑阵眼（子体不再二次分裂）。',
    counterTip: '在外环借 [紫霄雷] 连锁、[灼墨] 殉燃或范围爆伤连同子体一并清扫。',
  },
  healer: {
    id: 'healer',
    kind: 'healer',
    name: '青瘴巫灯',
    tag: '疗愈',
    accentColor: PALETTE.celadon,
    threat: '高',
    rewardText: '+4 灵石 · 净墨反爆',
    mechanicDesc: '停驻外环附近每 {2.8s} 释放碧青咒波治疗周围妖群；击杀爆出净墨青环反伤友妖！',
    counterTip: '优先用 [阵眼天雷] 或远程 [追踪] 器灵点杀，断奶同时反炸敌阵。',
  },
  shielder: {
    id: 'shielder',
    kind: 'shielder',
    name: '金钟墨傀',
    tag: '破盾',
    accentColor: PALETTE.gold,
    threat: '高',
    rewardText: '+4 灵石 · 破盾 2× 易伤',
    mechanicDesc: '自带独立金色护盾条，有盾期间减伤 {60%}；击碎金钟触发震屏顿帧与 {3s} {2×} [易伤]！',
    counterTip: '用高频 [剑气]、[寒晶折镜] [折射] 分束或 [紫霄雷] 极速破钟，随后瞬秒。',
  },
  blinker: {
    id: 'blinker',
    kind: 'blinker',
    name: '影墨折鬼',
    tag: '闪现',
    accentColor: '#465878',
    threat: '高',
    rewardText: '+3 灵石（诛影 +2）',
    mechanicDesc: '蛇形诡步逼近，每 {3.2s} 向前瞬闪 {68px} 越过外环；受控时击杀触发「诛影！」额外赏灵石。',
    counterTip: '用 [玄冰] [减速]、[冻结] 或 [伏雷镇杵] 麻痹定身，轻松触发「诛影！」。',
  },
  bomber: {
    id: 'bomber',
    kind: 'bomber',
    name: '赤煞自爆符',
    tag: '自爆',
    accentColor: '#d4482f',
    threat: '高',
    rewardText: '+3 灵石 · 殉爆清场',
    mechanicDesc: '高速搏动直扑阵眼，撞阵伤害极高；半路提前击破触发半径 {110} 巨型殉爆反炸全片妖潮！',
    counterTip: '盯紧赤煞符混入密集妖群的瞬间抢先点爆，用怪物炸怪物最解压！',
  },
  treasure: {
    id: 'treasure',
    kind: 'treasure',
    name: '鎏金藏宝匣',
    tag: '奇珍',
    accentColor: '#d9a036',
    threat: '奇珍',
    rewardText: '+8~14 飞舞金灵石',
    mechanicDesc: '沿外环限时横穿的秘宝金匣，绝不伤害阵眼，超时后携宝逃逸；击碎爆出漫天灵石雨！',
    counterTip: '出现瞬间立刻砸 [阵眼天雷] 或切环集火，白嫖海量 [灵石] 加速成型！',
  },
  boss: {
    id: 'boss',
    kind: 'boss',
    name: '三大墨印首领',
    tag: '首领',
    accentColor: '#a8281c',
    threat: '首领',
    rewardText: '+14 灵石 · +6 永久道韵',
    mechanicDesc: '每 {3} 波轮换降临三大机制首领，血量跌破 {66%} 与 {33%} 触发阶段爆发；破印额外赏 {+6} [道韵]！',
    counterTip: '留好 [阵眼天雷] 与 [三环交汇] 终极法术，在破盾或 [易伤] 窗口集中斩首。',
  },
};

export const BOSS_CODEX_ENTRIES: EnemyCodexEntry[] = [
  {
    id: 'boss_seal_warden',
    kind: 'boss',
    bossArchetype: 'seal_warden',
    name: '玄墨镇纸印',
    tag: '召卫首领',
    accentColor: '#3a3531',
    threat: '首领',
    rewardText: '+14 灵石 · +6 道韵',
    mechanicDesc: '周期召唤墨点与玄甲镇碑拱卫本体；血量跌破 {66%} / {33%} 时震出环状护印墨潮。',
    counterTip: '用 [流星]、[月刃] 与 [对角连携] 清掉护卫，[墨毒] [蚀甲] 瓦解厚甲。',
  },
  {
    id: 'boss_crimson_tyrant',
    kind: 'boss',
    bossArchetype: 'crimson_tyrant',
    name: '赤朱煞印',
    tag: '狂锋首领',
    accentColor: PALETTE.cinnabar,
    threat: '首领',
    rewardText: '+14 灵石 · +6 道韵',
    mechanicDesc: '周期蓄力猛冲并向阵眼抛掷 [赤煞自爆符]；阶段爆发时震波猛进并连掷双赤煞符。',
    counterTip: '借 [玄冰] [减速] 拖缓冲锋，趁赤煞符刚离手立刻点爆反炸首领本体！',
  },
  {
    id: 'boss_abyssal_sovereign',
    kind: 'boss',
    bossArchetype: 'abyssal_sovereign',
    name: '幽冥裂阵尊',
    tag: '裂盾首领',
    accentColor: PALETTE.violet,
    threat: '首领',
    rewardText: '+14 灵石 · +6 道韵',
    mechanicDesc: '自带高额裂阵金盾并召唤 [青瘴巫灯] 回血；阶段爆发重新举盾并召来巫灯与折鬼。',
    counterTip: '先斩巫灯断回血，高频火力破盾触发 {2×} [易伤] 后立刻砸下 [阵眼天雷] 斩杀！',
  },
];
