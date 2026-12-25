import { PALETTE } from './palette.ts';
import type {
  GeoFormationId,
  RoleTrait,
  SchoolTrait,
  SynergyDef,
  SynergyKind,
} from '../types/game.ts';

export interface TraitTierDesc {
  tier: 2 | 3 | 4 | 5;
  name: string;
  summary: string;
  detail: string;
}

export interface SchoolSetDef {
  id: SchoolTrait;
  name: string;
  color: string;
  shortTag: string;
  tiers: [TraitTierDesc, TraitTierDesc, TraitTierDesc, TraitTierDesc];
}

export interface RoleSetDef {
  id: RoleTrait;
  name: string;
  color: string;
  shortTag: string;
  tiers: [TraitTierDesc, TraitTierDesc, TraitTierDesc, TraitTierDesc];
}

export interface GeoTierDesc {
  tier: 1 | 2 | 3;
  badge: '小' | '大' | '满';
  name: string;
  condition: string;
  detail: string;
}

export interface GeoFormationDef {
  id: GeoFormationId;
  name: string;
  color: string;
  shortRule: string;
  tiers: [GeoTierDesc, GeoTierDesc, GeoTierDesc];
}

export const SCHOOL_ORDER: SchoolTrait[] = [
  'sword',
  'flame',
  'frost',
  'thunder',
  'taiji',
  'wood',
];

export const ROLE_ORDER: RoleTrait[] = ['offense', 'control', 'guard', 'pivot'];

export const GEO_FORMATION_ORDER: GeoFormationId[] = [
  'adjacency',
  'opposition',
  'triad_hexagram',
  'quadrant',
  'bagua',
  'alignment',
];

export const SCHOOL_SET_DEFS: Record<SchoolTrait, SchoolSetDef> = {
  sword: {
    id: 'sword',
    name: '剑宗',
    color: PALETTE.celadon,
    shortTag: '飞剑齐射 · 穿透裂斩',
    tiers: [
      {
        tier: 2,
        name: '青锋初鸣',
        summary: '剑宗 [提速] {+15%} · [穿透] {+1}',
        detail: '所有剑宗器灵施法 [提速] {+15%}，剑气与剑符额外 [穿透] {+1} 名墨妖。',
      },
      {
        tier: 3,
        name: '双影御剑',
        summary: '每 {2} 次施法追发 {2} 柄 [飞剑]',
        detail: '剑宗器灵每施法 {2} 次，额外御出 {2} 柄 [追踪] 青瓷剑影穿刺敌群。',
      },
      {
        tier: 4,
        name: '万剑护阵',
        summary: '每 {2.8s} 阵眼 [齐射] {6} 柄剑影',
        detail: '开启 [万剑归宗] 护阵，每 {2.8s} 在 [阵眼] 凝出 {6} 柄青瓷 [飞剑] 寻敌穿刺。',
      },
      {
        tier: 5,
        name: '万剑归宗',
        summary: '{10} 柄仙剑 · {30%} 裂斩减 CD',
        detail: '每 {2.4s} [齐射] {10} 柄鎏金仙剑，命中 {30%} 裂出副剑并缩减全阵冷却。',
      },
    ],
  },
  flame: {
    id: 'flame',
    name: '流火',
    color: '#cf572c',
    shortTag: '灼墨殉燃 · 焚天火海',
    tiers: [
      {
        tier: 2,
        name: '星火灼墨',
        summary: '附加 {3s} [灼墨] · 点亮 [流火] 护盾',
        detail: '流火命中附加 {3s} [灼墨] 持续火伤，并点亮旋转护盾的朱砂 [流火] 拖尾。',
      },
      {
        tier: 3,
        name: '炎爆殉燃',
        summary: '[灼墨] 阵亡触发 [引爆] 传染',
        detail: '附带 [灼墨] 的墨妖阵亡时立刻发生烈焰 [引爆]，向周围传染火毒。',
      },
      {
        tier: 4,
        name: '离火温阵',
        summary: '范围 {+28%} · 灼伤翻倍 · 阵眼 [回血]',
        detail: '流火爆破半径 {+28%}、[灼墨] 伤害翻倍，且每 {2.6s} 温养 [阵眼] [回血]。',
      },
      {
        tier: 5,
        name: '焚天朱雀',
        summary: '周期炎浪结算全场 {250%} 剩余灼烧',
        detail: '每 {3.4s} 荡出焚天朱雀炎浪，立刻引爆结算全场敌人 {250%} 剩余 [灼墨] 伤害。',
      },
    ],
  },
  frost: {
    id: 'frost',
    name: '玄冰',
    color: PALETTE.frost,
    shortTag: '寒霜脆裂 · 冻结冰封',
    tiers: [
      {
        tier: 2,
        name: '寒意侵骨',
        summary: '对 [减速] 伤 {+15%} · 减速时长 {+35%}',
        detail: '全阵对处于 [减速] 状态的墨妖伤害 {+15%}，[玄冰] 减速持续延长 {+35%}。',
      },
      {
        tier: 3,
        name: '极寒脆裂',
        summary: '血量 {<22%} 寒霜小妖直接碎冰斩杀',
        detail: '被 [减速] 或 [冻结] 的普通墨妖血量低于 {22%} 时直接碎冰斩杀并迸溅霜屑。',
      },
      {
        tier: 4,
        name: '凛冬结界',
        summary: '周期扩散霜环施加 {0.8s} [冻结]',
        detail: '每 {3.2s} 从阵眼扩散六棱凛冬霜环，将范围内墨妖 [冻结] {0.8s} 并造成冻伤。',
      },
      {
        tier: 5,
        name: '万里冰封',
        summary: '碎冰迸射 {6} 冰棱 · 受控增伤 {+32%}',
        detail: '每次碎冰斩杀向外迸射 {6} 枚 [穿透] 冰棱，全阵对受控目标增伤提升至 {+32%}。',
      },
    ],
  },
  thunder: {
    id: 'thunder',
    name: '紫雷',
    color: PALETTE.violet,
    shortTag: '链雷弹射 · 冰雷天罚',
    tiers: [
      {
        tier: 2,
        name: '引雷成链',
        summary: '链雷 {+1} 跳 · 击中减速触发 [冰雷碎爆]',
        detail: '所有 [紫霄雷] 额外弹射 {+1} 名目标；命中 [减速] 敌人立刻引爆 [冰雷碎爆]。',
      },
      {
        tier: 3,
        name: '霄雷蓄势',
        summary: '链雷衰减减半 · [阵眼天雷] CD {-25%}',
        detail: '链雷跳次衰减幅度减半，主动技 [阵眼天雷] 冷却大幅缩短 {-25%}。',
      },
      {
        tier: 4,
        name: '九霄雷域',
        summary: '每 {2.6s} 自动劈下 {3} 道落雷与 [感电]',
        detail: '每 {2.6s} 自动锁定妖群劈下 {3} 道九霄落雷并施加 [感电] [易伤]。',
      },
      {
        tier: 5,
        name: '紫霄神罚',
        summary: '累计 {12} 次雷击免费劈下全屏小天雷',
        detail: '全阵每累计触发 {12} 次雷击，免费降下覆盖全场的紫霄小 [天雷] 与感电震爆。',
      },
    ],
  },
  taiji: {
    id: 'taiji',
    name: '太极',
    color: PALETTE.gold,
    shortTag: '阴阳合璧 · 几何倍增',
    tiers: [
      {
        tier: 2,
        name: '两仪初转',
        summary: '几何阵法伤 {+18%} · 交替微太极汐',
        detail: '全场几何 [共鸣] 伤害 {+18%}，并周期交替荡出温和太阴聚汐与太阳震汐。',
      },
      {
        tier: 3,
        name: '阴阳合璧',
        summary: '展开阵眼太极图强力 [牵引] 与震爆',
        detail: '正式点亮 [阴阳合璧] 旋转太极图，交替施放强力 [太阴聚涡] 与 [太阳震爆]。',
      },
      {
        tier: 4,
        name: '乾坤充能',
        summary: '相位切换赐全阵 {1.5s} [提速] {+35%}',
        detail: '每次阴阳相位切换时触发乾坤充能，赐予全场器灵 {1.5s} 的 {+35%} 急速爆发。',
      },
      {
        tier: 5,
        name: '混元无极',
        summary: '聚涡震爆融合 · 几何阵法伤 {+60%}',
        detail: '太极相变同步融合聚涡与鎏金大震爆，全场几何 [共鸣] 威力飙升至 {+60%}。',
      },
    ],
  },
  wood: {
    id: 'wood',
    name: '青木',
    color: '#3f8c66',
    shortTag: '蚀墨剧毒 · 润脉生生',
    tiers: [
      {
        tier: 2,
        name: '青木凝露',
        summary: '开波 {+15} [护盾] · 毒/盾/疗 {+25%}',
        detail: '每波开启赐予 [阵眼] {+15} [护盾]，[墨毒] 伤害与全阵护盾/治疗效果 {+25%}。',
      },
      {
        tier: 3,
        name: '净木飞刺',
        summary: '获 [护盾]/[回血] 时迸射追踪毒刺',
        detail: '每次 [阵眼] 获得护盾或治疗时，自动向附近墨妖迸射附带 [墨毒] 的青木灵刺。',
      },
      {
        tier: 4,
        name: '枯荣化脉',
        summary: '[墨毒] 上限 {+2} · [蚀甲] 翻倍 · 溢盾转疗',
        detail: '[墨毒] 叠层上限 {+2} 且 [蚀甲] 翻倍，溢出 [护盾] 自动转化为持续 [回血]。',
      },
      {
        tier: 5,
        name: '生生不息',
        summary: '盾/疗 {+50%} · 每秒向中毒敌齐发净波',
        detail: '全阵护盾与治疗 {+50%}，每秒自动向所有中毒墨妖齐发 [净墨] 青莲震波。',
      },
    ],
  },
};

export const ROLE_SET_DEFS: Record<RoleTrait, RoleSetDef> = {
  offense: {
    id: 'offense',
    name: '攻伐',
    color: PALETTE.cinnabar,
    shortTag: '火力压制 · 暴击剑雨',
    tiers: [
      {
        tier: 2,
        name: '锋芒初露',
        summary: '[攻伐] 伤害 {+14%}',
        detail: '所有攻伐职能器灵基础伤害提升 {+14%}。',
      },
      {
        tier: 3,
        name: '锐不可当',
        summary: '[攻伐] 伤害 {+28%} · 弹速 {+15%}',
        detail: '攻伐器灵伤害提升至 {+28%}，且弹道飞行速度加快 {+15%}。',
      },
      {
        tier: 4,
        name: '破阵会心',
        summary: '全场暴击率 {+18%}（{1.6×} 暴伤）',
        detail: '攻伐伤害 {+34%}，且全场器灵获得 {18%} 会心暴击几率（造成 {1.6×} 伤害）。',
      },
      {
        tier: 5,
        name: '百兵齐鸣',
        summary: '[攻伐] 伤害 {+52%} + 额外剑雨齐发',
        detail: '攻伐伤害飙升至 {+52%}，且周期追加额外赤金剑雨覆盖全场。',
      },
    ],
  },
  control: {
    id: 'control',
    name: '控场',
    color: PALETTE.frost,
    shortTag: '延长控时 · 受控增伤',
    tiers: [
      {
        tier: 2,
        name: '滞墨凝神',
        summary: '[减速]/[易伤]/[墨毒] 时长 {+20%}',
        detail: '全阵施加的减速、易伤、灼烧与毒素持续时间延长 {+20%}。',
      },
      {
        tier: 3,
        name: '乘虚破隙',
        summary: '受控敌人承受全伤害 {+16%}',
        detail: '处于任意减速、冻结、眩晕或中毒状态的敌人额外承受 {+16%} 全伤害。',
      },
      {
        tier: 4,
        name: '滞墨法域',
        summary: '控场命中 {25%} 留滞墨残阵',
        detail: '控场技能命中时 {25%} 几率在原地留下滞墨涟漪持续减速周围墨妖。',
      },
      {
        tier: 5,
        name: '天罗缚妖',
        summary: '受控承伤 {+35%} · 削弱首领韧性',
        detail: '受控敌人承伤提高至 {+35%}，并大幅削弱首领抗击退与护甲韧性。',
      },
    ],
  },
  guard: {
    id: 'guard',
    name: '护体',
    color: PALETTE.jade,
    shortTag: '厚盾反震 · 固本清场',
    tiers: [
      {
        tier: 2,
        name: '玄甲固本',
        summary: '[护盾] 上限 {+25} · 盾/疗 {+18%}',
        detail: '阵眼 [护盾] 上限提高 {+25}，护体类护盾与治疗量提升 {+18%}。',
      },
      {
        tier: 3,
        name: '带盾蓄势',
        summary: '有盾时全阵增伤 {+15%} + 反震',
        detail: '[阵眼] 拥有护盾期间全阵伤害 {+15%}，且受击自动向近敌迸发反震波。',
      },
      {
        tier: 4,
        name: '破盾震岳',
        summary: '破盾触发全屏 [击退]（CD {8s}）',
        detail: '护盾被击破瞬间触发全屏鎏金震退与清弹幕（冷却 {8s}），危急保命。',
      },
      {
        tier: 5,
        name: '金刚莲台',
        summary: '盾/疗 {+45%} + 常驻金莲碾压环',
        detail: '全阵护盾与回血 {+45%}，并在阵眼外常驻旋转金莲环持续碾碎近身墨妖。',
      },
    ],
  },
  pivot: {
    id: 'pivot',
    name: '灵枢',
    color: PALETTE.gold,
    shortTag: '全阵提速 · 充能刷冷',
    tiers: [
      {
        tier: 2,
        name: '灵脉通畅',
        summary: '全阵施法 [提速] {+12%}',
        detail: '所有环上器灵施法速度统一提升 {+12%}。',
      },
      {
        tier: 3,
        name: '枢机传灵',
        summary: '灵枢施法为邻位充能 {0.35s}',
        detail: '每当灵枢器灵施法，立刻为同环左右邻位器灵缩减 {0.35s} 冷却。',
      },
      {
        tier: 4,
        name: '周天共振',
        summary: '全阵 [提速] {+28%} · [共鸣] 频率 {+22%}',
        detail: '全阵施法 [提速] 达 {+28%}，且所有几何阵法与套装触发频率提高 {+22%}。',
      },
      {
        tier: 5,
        name: '天枢归元',
        summary: '全阵 [提速] {+45%} · 三环交汇刷半冷',
        detail: '全阵 [提速] {+45%}，每次触发 [三环贯日] 立刻重置全场一半冷却时间。',
      },
    ],
  },
};

export const GEO_FORMATION_DEFS: Record<GeoFormationId, GeoFormationDef> = {
  adjacency: {
    id: 'adjacency',
    name: '邻位连珠',
    color: '#d47a2e',
    shortRule: '同环相邻连位',
    tiers: [
      {
        tier: 1,
        badge: '小',
        name: '邻位双星',
        condition: '任意 {1} 对同环相邻',
        detail: '相邻双灵彼此 [提速] {+12%}，间歇斩出连接弧光切伤近敌。',
      },
      {
        tier: 2,
        badge: '大',
        name: '三星连珠',
        condition: '单环 {3} 连或累计 {3} 对',
        detail: '相邻器灵 [提速] {+20%}，连线化为 [灼墨] 流光弦壁持续伤敌。',
      },
      {
        tier: 3,
        badge: '满',
        name: '周环连珠',
        condition: '任意环闭环或累计 {6} 对',
        detail: '相邻器灵 [提速] {+30%}，周期向外扩散鎏金 [击退] 环波清场。',
      },
    ],
  },
  opposition: {
    id: 'opposition',
    name: '对角连携',
    color: PALETTE.cinnabar,
    shortRule: '同环 180° 相对双位',
    tiers: [
      {
        tier: 1,
        badge: '小',
        name: '一弦破墨',
        condition: '{1} 对 {180°} 对角',
        detail: '相对双灵之间织出 {1} 道高能 [激光] 弦，切割穿行墨妖。',
      },
      {
        tier: 2,
        badge: '大',
        name: '十字交锋',
        condition: '{2~3} 对 {180°} 对角',
        detail: '全部 [激光] 弦伤害 {+35%}，切割命中附带 [减速] 火星。',
      },
      {
        tier: 3,
        badge: '满',
        name: '八方天罗',
        condition: '{≥4} 对 {180°} 对角',
        detail: '织成加粗金红天罗激光网，周期爆发冲霄贯穿 [激光] 破阵。',
      },
    ],
  },
  triad_hexagram: {
    id: 'triad_hexagram',
    name: '三才六合',
    color: PALETTE.celadon,
    shortRule: '中环 3 / 4-5 / 6 位递增',
    tiers: [
      {
        tier: 1,
        badge: '小',
        name: '三才小阵',
        condition: '中环任意 {3} 枚（正 {120°} 额外 {+25%}）',
        detail: '结出青碧三才阵域周期群伤并赐 [护盾]；正等边三才威力额外 {+25%}。',
      },
      {
        tier: 2,
        badge: '大',
        name: '五星拱中',
        condition: '中环 {4~5} 枚',
        detail: '展开多边形阵域赐全阵加速脉冲，并周期 [齐射] {3} 柄 [星芒飞剑]。',
      },
      {
        tier: 3,
        badge: '满',
        name: '六合星芒',
        condition: '中环 {6/6} 全满',
        detail: '绽放双三角旋转六芒星阵，周期向全图 [齐射] {6} 柄高伤 [穿透] [星芒飞剑]。',
      },
    ],
  },
  quadrant: {
    id: 'quadrant',
    name: '四象圣方',
    color: PALETTE.amber,
    shortRule: '内环或外环 90° 四位（3/4即亮）',
    tiers: [
      {
        tier: 1,
        badge: '小',
        name: '残缺四象',
        condition: '内环或外环 {90°} 组达 {3/4}',
        detail: '以金色虚线勾勒缺失第 {4} 角，提前周期触发残象 [四方震波]。',
      },
      {
        tier: 2,
        badge: '大',
        name: '完整四象',
        condition: '至少 {1} 组完整 {4/4}',
        detail: '点亮实心鎏金圣方，四顶点齐发强力 [四方震波] 击溃周围墨潮。',
      },
      {
        tier: 3,
        badge: '满',
        name: '双象镇岳',
        condition: '{≥2} 组完整 {4/4}',
        detail: '震波半径 {+35%}、伤害 {+50%}，且为命中墨妖施加群体 [易伤]。',
      },
    ],
  },
  bagua: {
    id: 'bagua',
    name: '八卦周天',
    color: '#2d7a70',
    shortRule: '外环 4 / 6 / 8 位递增',
    tiers: [
      {
        tier: 1,
        badge: '小',
        name: '四卦半阵',
        condition: '外环 {≥4} 枚',
        detail: '点亮半轮八卦阵纹，全阵施法 [提速] {+12%}、全伤害 {+10%}。',
      },
      {
        tier: 2,
        badge: '大',
        name: '六爻灵轮',
        condition: '外环 {≥6} 枚',
        detail: '全阵 [提速] {+22%}、全伤害 {+20%}，且器灵射程扩大 {+15%}。',
      },
      {
        tier: 3,
        badge: '满',
        name: '八卦周天',
        condition: '外环 {8/8} 全满',
        detail: '全阵 [提速] {+35%}、全伤害 {+32%}，周期沿外环降下金雷扫场。',
      },
    ],
  },
  alignment: {
    id: 'alignment',
    name: '多环交汇',
    color: PALETTE.gold,
    shortRule: '相邻双环 / 三环同径交会',
    tiers: [
      {
        tier: 1,
        badge: '小',
        name: '双环交汇',
        condition: '任意相邻两环各有器灵',
        detail: '逆向旋转高频触发 [快交] {10} 组反应；同向旋转进入持续 [锁轨] 集火光桥。',
      },
      {
        tier: 2,
        badge: '大',
        name: '三环贯日',
        condition: '内·中·外三环均有器灵',
        detail: '三环同径对齐时依流派特征绽放 {6} 大三环终极法术，贯穿全图。',
      },
      {
        tier: 3,
        badge: '满',
        name: '群星共振',
        condition: '内·中·外三环各 {≥2} 枚',
        detail: '三环终极交会增伤 {+40%}，每次触发立刻为全场器灵缩减冷却。',
      },
    ],
  },
};

// ==================== 兼容旧十重共鸣字典（平滑过渡用） ====================
export const SYNERGY_DEFS: Record<SynergyKind, SynergyDef> = {
  opposition: {
    kind: 'opposition',
    name: '对角连携',
    shortRule: '同环 180° 相对双位',
    description: '同环成对角落位时，两器灵之间织出流光丝线，切割并灼伤一切穿行墨妖。',
    color: PALETTE.cinnabar,
  },
  triad: {
    kind: 'triad',
    name: '三才三角',
    shortRule: '中环 3 位起（正120°更强）',
    description: '中环三枚器灵结出青碧三才阵域，持续群伤并赐予阵眼护盾。',
    color: PALETTE.celadon,
  },
  quadrant: {
    kind: 'quadrant',
    name: '四象圣方',
    shortRule: '内环或外环90°组 3/4 起亮',
    description: '结成鎏金四象圣方阵域，周期向四方荡出四象震波击溃周围墨潮。',
    color: PALETTE.amber,
  },
  hexagram: {
    kind: 'hexagram',
    name: '六合星芒',
    shortRule: '中环 6/6 全满',
    description: '中环六槽俱全，绽放旋转六芒星阵，周期齐射鎏金星芒飞剑穿透全图。',
    color: PALETTE.gold,
  },
  bagua: {
    kind: 'bagua',
    name: '八卦周天',
    shortRule: '外环 4/6/8 位三阶递增',
    description: '外环落子逐步点亮四卦、六爻至八卦周天，大幅提升全阵攻速与伤害。',
    color: '#2d7a70',
  },
  alignment: {
    kind: 'alignment',
    name: '多环交汇',
    shortRule: '双环快交/锁轨 · 三环贯日',
    description: '运转中相邻两环交会触发双环反应或锁轨光桥，三环齐聚绽放终极法术。',
    color: PALETTE.gold,
  },
  taiji: {
    kind: 'taiji',
    name: '阴阳合璧',
    shortRule: '太极流派 / 阴阳双核',
    description: '太极流派或阴阳双核同场激活阵眼旋转太极图，交替施放太阴牵引与太阳震爆。',
    color: PALETTE.violet,
  },
  sword_array: {
    kind: 'sword_array',
    name: '万剑归宗',
    shortRule: '剑宗阶梯 / 攻伐集群',
    description: '周期在阵眼外凝聚 6～10 柄青瓷剑影盘旋护阵，随即齐发寻敌穿刺！',
    color: PALETTE.jade,
  },
  frost_thunder: {
    kind: 'frost_thunder',
    name: '冰雷交织',
    shortRule: '玄冰 + 紫雷',
    description: '紫霄天雷击中处于玄冰减速状态的墨妖时，引爆冰雷碎裂电弧连锁爆伤！',
    color: PALETTE.frost,
  },
  flame_guard: {
    kind: 'flame_guard',
    name: '流火护天',
    shortRule: '流火 + 护体',
    description: '为旋转护盾点燃朱砂流火拖尾，碰触迸发烈焰火星并温养回复阵眼灵力。',
    color: '#cf572c',
  },
};

export const SYNERGY_ORDER: SynergyKind[] = [
  'alignment',
  'opposition',
  'triad',
  'quadrant',
  'hexagram',
  'bagua',
  'taiji',
  'sword_array',
  'frost_thunder',
  'flame_guard',
];
