import { PALETTE } from './palette.ts';
import { SPIRIT_MAP } from './spirits.ts';
import type {
  GrandConjunctionKind,
  SpiritDef,
  SpiritId,
  TwoRingReactionId,
} from '../types/game.ts';

export interface TwoRingReactionDef {
  id: TwoRingReactionId;
  name: string;
  shortTag: string;
  pairRule: string;
  fastDesc: string;
  lockDesc: string;
  color: string;
  secondaryColor: string;
  powerScale: number;
}

export interface GrandConjunctionDef {
  kind: GrandConjunctionKind;
  name: string;
  rule: string;
  description: string;
  color: string;
  secondaryColor: string;
  powerScale: number;
}

export const TWO_RING_REACTION_ORDER: TwoRingReactionId[] = [
  'twin_echo',
  'frost_thunder_arc',
  'flame_sword_wave',
  'taiji_shockwave',
  'frost_flame_steam',
  'thunder_sword_arc',
  'blade_aegis_pulse',
  'pivot_amp_surge',
  'swift_shadow_flash',
  'starfire_barrage',
];

export const TWO_RING_REACTIONS: Record<TwoRingReactionId, TwoRingReactionDef> = {
  twin_echo: {
    id: 'twin_echo',
    name: '聚灵双发',
    shortTag: '同名回响 · 刷冷',
    pairRule: '任意两枚同名器灵交会',
    fastDesc: '[快交] 立刻同步回响施法并缩减双方 {35%} 冷却。',
    lockDesc: '[锁轨] 光桥内每 {0.42s} 持续齐发强化双影灵弹。',
    color: PALETTE.gold,
    secondaryColor: PALETTE.celadon,
    powerScale: 1.25,
  },
  frost_thunder_arc: {
    id: 'frost_thunder_arc',
    name: '碎冰链雷',
    shortTag: '霜雷弧波 · 4跳链雷',
    pairRule: '[玄冰] + [紫雷]',
    fastDesc: '[快交] 沿径扫出霜雷弧波并绽放 {4} 跳 [冰雷碎爆] 链雷。',
    lockDesc: '[锁轨] 拉开持续霜雷走廊，高频 [减速] 并持续麻痹首领。',
    color: PALETTE.frost,
    secondaryColor: PALETTE.violet,
    powerScale: 1.35,
  },
  flame_sword_wave: {
    id: 'flame_sword_wave',
    name: '炎龙剑气',
    shortTag: '巨型赤金穿透剑气',
    pairRule: '[流火] + [剑宗]',
    fastDesc: '[快交] 斩出巨型 [穿透] 赤金炎龙 [剑气] 并附带 [灼墨]。',
    lockDesc: '[锁轨] 沿径高频倾泻炽焰剑影，精准集火高血首领。',
    color: '#d4482f',
    secondaryColor: PALETTE.gold,
    powerScale: 1.38,
  },
  taiji_shockwave: {
    id: 'taiji_shockwave',
    name: '太极震荡',
    shortTag: '聚怪牵引 · 延时震爆',
    pairRule: '双 [太极]（阴阳交会更强）',
    fastDesc: '[快交] 先以漩涡 [牵引] 聚怪，{0.24s} 后原地爆发鎏金 [太阳震爆]。',
    lockDesc: '[锁轨] 持续维持两仪力场，交替 [牵引] 与 [易伤] 镇压敌潮。',
    color: PALETTE.violet,
    secondaryColor: PALETTE.gold,
    powerScale: 1.32,
  },
  frost_flame_steam: {
    id: 'frost_flame_steam',
    name: '寒焰蒸爆',
    shortTag: '水墨蒸汽融爆',
    pairRule: '[玄冰] + [流火]',
    fastDesc: '[快交] 引发水墨蒸汽大 [引爆]，对 [减速] 目标额外增伤 {+45%}。',
    lockDesc: '[锁轨] 沿径喷涌冷热蒸汽脉冲，持续融甲并压制妖群。',
    color: '#c94a38',
    secondaryColor: PALETTE.frost,
    powerScale: 1.36,
  },
  thunder_sword_arc: {
    id: 'thunder_sword_arc',
    name: '御雷剑影',
    shortTag: '感电飞剑 · 电弧穿刺',
    pairRule: '[紫雷] + [剑宗]',
    fastDesc: '[快交] 御出 {3} 道缠雷 [穿透] 剑影，命中附带 [感电] 弹射。',
    lockDesc: '[锁轨] 编织持续雷剑光束，高频抽击路径一切墨妖。',
    color: PALETTE.violet,
    secondaryColor: PALETTE.celadon,
    powerScale: 1.3,
  },
  blade_aegis_pulse: {
    id: 'blade_aegis_pulse',
    name: '刃盾脉冲',
    shortTag: '护盾震波 · 剑气反击',
    pairRule: '[护体] + [攻伐]',
    fastDesc: '[快交] 赐予 [阵眼] {+6} [护盾] 并沿径横扫一道 [击退] 刃波。',
    lockDesc: '[锁轨] 构筑旋转剑盾壁垒，持续挡怪加盾并反切近敌。',
    color: PALETTE.jade,
    secondaryColor: PALETTE.cinnabar,
    powerScale: 1.22,
  },
  pivot_amp_surge: {
    id: 'pivot_amp_surge',
    name: '灵仪增幅',
    shortTag: '充能刷冷 · 增幅光束',
    pairRule: '[灵枢] + 任意搭档',
    fastDesc: '[快交] 立刻为搭档缩减 {40%} 冷却并射出鎏金增幅灵束。',
    lockDesc: '[锁轨] 持续向搭档灌注灵脉，令其攻速飙升并连射灵光。',
    color: PALETTE.gold,
    secondaryColor: PALETTE.amber,
    powerScale: 1.2,
  },
  swift_shadow_flash: {
    id: 'swift_shadow_flash',
    name: '星迅折影',
    shortTag: '折影毒霜 · 迅疾穿刺',
    pairRule: '[青木]/[控场]/[剑宗] 协同',
    fastDesc: '[快交] 迸出 {3} 道折影灵矢，附带 [墨毒] 或 [减速] 压制敌阵。',
    lockDesc: '[锁轨] 沿径织出灵影针雨，持续叠加控场与蚀甲效果。',
    color: '#3f8c66',
    secondaryColor: PALETTE.celadon,
    powerScale: 1.18,
  },
  starfire_barrage: {
    id: 'starfire_barrage',
    name: '星火坠击',
    shortTag: '通用兜底 · 星火齐坠',
    pairRule: '其余任意双环器灵组合',
    fastDesc: '[快交] 沿径齐坠 {3} 枚鎏金星火，落地造成范围 [震荡] 伤。',
    lockDesc: '[锁轨] 沿光桥持续倾泻连珠星火，稳定压低首领血线。',
    color: PALETTE.amber,
    secondaryColor: PALETTE.gold,
    powerScale: 1.15,
  },
};

function toSpiritDef(sp: SpiritDef | SpiritId): SpiritDef {
  return typeof sp === 'string' ? SPIRIT_MAP[sp] : sp;
}

/**
 * Pure, order-independent resolver covering 100% of all 20 × 20 spirit pairs.
 */
export function resolveTwoRingReaction(
  spA: SpiritDef | SpiritId,
  spB: SpiritDef | SpiritId
): TwoRingReactionDef {
  const a = toSpiritDef(spA);
  const b = toSpiritDef(spB);

  if (a.id === b.id) {
    return TWO_RING_REACTIONS.twin_echo;
  }

  const hasSchool = (s1: SpiritDef['school'], s2: SpiritDef['school']): boolean =>
    (a.school === s1 && b.school === s2) || (a.school === s2 && b.school === s1);

  if (hasSchool('frost', 'thunder')) {
    return TWO_RING_REACTIONS.frost_thunder_arc;
  }
  if (hasSchool('flame', 'sword')) {
    return TWO_RING_REACTIONS.flame_sword_wave;
  }
  if (a.school === 'taiji' && b.school === 'taiji') {
    return TWO_RING_REACTIONS.taiji_shockwave;
  }
  if (hasSchool('frost', 'flame')) {
    return TWO_RING_REACTIONS.frost_flame_steam;
  }
  if (hasSchool('thunder', 'sword')) {
    return TWO_RING_REACTIONS.thunder_sword_arc;
  }

  const hasRolePair = (r1: SpiritDef['role'], r2: SpiritDef['role']): boolean =>
    (a.role === r1 && b.role === r2) || (a.role === r2 && b.role === r1);

  if (hasRolePair('guard', 'offense')) {
    return TWO_RING_REACTIONS.blade_aegis_pulse;
  }
  if (a.role === 'pivot' || b.role === 'pivot') {
    return TWO_RING_REACTIONS.pivot_amp_surge;
  }
  if (
    a.school === 'wood' ||
    b.school === 'wood' ||
    a.role === 'control' ||
    b.role === 'control' ||
    a.school === 'sword' ||
    b.school === 'sword'
  ) {
    return TWO_RING_REACTIONS.swift_shadow_flash;
  }

  return TWO_RING_REACTIONS.starfire_barrage;
}

export const GRAND_CONJUNCTION_ORDER: GrandConjunctionKind[] = [
  'taiji_annihilation',
  'frost_thunder_tribulation',
  'myriad_swords_pierce',
  'crimson_meteor_fall',
  'golden_bell_bastion',
  'triad_celestial_beam',
];

export const GRAND_CONJUNCTIONS: Record<GrandConjunctionKind, GrandConjunctionDef> = {
  taiji_annihilation: {
    kind: 'taiji_annihilation',
    name: '两仪灭阵',
    rule: '三环含阴阳双核或 {≥2} 枚 [太极]',
    description: '吞并双环反应，沿径强力 [牵引] 聚怪后降下混元黑白大震爆并施加高额 [易伤]。',
    color: PALETTE.violet,
    secondaryColor: PALETTE.gold,
    powerScale: 1.55,
  },
  frost_thunder_tribulation: {
    kind: 'frost_thunder_tribulation',
    name: '冰雷天劫',
    rule: '三环同时包含 [玄冰] 与 [紫雷]',
    description: '沿贯穿光束 [冻结] 整条路径并连续劈下 {5} 道紫金劫雷引爆 [冰雷碎爆]。',
    color: PALETTE.frost,
    secondaryColor: PALETTE.violet,
    powerScale: 1.5,
  },
  myriad_swords_pierce: {
    kind: 'myriad_swords_pierce',
    name: '万剑贯日',
    rule: '三环含 {≥2} 枚 [剑宗]（或剑宗+攻伐）',
    description: '瞬间沿射线 [齐射] {8} 柄巨型穿透鎏金剑影，贯穿全图并返还冷却。',
    color: PALETTE.celadon,
    secondaryColor: PALETTE.gold,
    powerScale: 1.48,
  },
  crimson_meteor_fall: {
    kind: 'crimson_meteor_fall',
    name: '炽星天陨',
    rule: '三环含 {≥2} 枚 [流火]（或流星灵枢+流火）',
    description: '沿径呼唤 {5} 颗巨型赤金 [流星] 连环轰炸，留下一整条灼烧焦土。',
    color: '#d4482f',
    secondaryColor: PALETTE.amber,
    powerScale: 1.52,
  },
  golden_bell_bastion: {
    kind: 'golden_bell_bastion',
    name: '金钟镇岳',
    rule: '三环含 {≥2} 枚 [护体]（或紫冥灵钟+护体）',
    description: '赐予 [阵眼] 大额 [护盾] 与 [回血]，荡出全图鎏金钟波重度 [击退] 妖潮。',
    color: PALETTE.gold,
    secondaryColor: PALETTE.jade,
    powerScale: 1.35,
  },
  triad_celestial_beam: {
    kind: 'triad_celestial_beam',
    name: '三才贯阵',
    rule: '其余任意三环器灵同径对齐',
    description: '绽放贯穿天地的鎏金三才光束并 [齐射] 追踪 [流星雨]，均衡清场。',
    color: PALETTE.gold,
    secondaryColor: PALETTE.cinnabar,
    powerScale: 1.4,
  },
};

/**
 * Resolves which of the 6 Grand Conjunctions fires when inner, mid, and outer rings align.
 */
export function resolveGrandConjunction(
  spIn: SpiritDef | SpiritId,
  spMid: SpiritDef | SpiritId,
  spOut: SpiritDef | SpiritId
): GrandConjunctionDef {
  const list = [toSpiritDef(spIn), toSpiritDef(spMid), toSpiritDef(spOut)];
  const countSchool = (s: SpiritDef['school']) => list.filter((d) => d.school === s).length;
  const countRole = (r: SpiritDef['role']) => list.filter((d) => d.role === r).length;
  const hasId = (id: SpiritId) => list.some((d) => d.id === id);

  if ((hasId('taiji_yin') && hasId('taiji_yang')) || countSchool('taiji') >= 2) {
    return GRAND_CONJUNCTIONS.taiji_annihilation;
  }
  if (countSchool('frost') >= 1 && countSchool('thunder') >= 1) {
    return GRAND_CONJUNCTIONS.frost_thunder_tribulation;
  }
  if (countSchool('sword') >= 2 || (countSchool('sword') >= 1 && countRole('offense') >= 2)) {
    return GRAND_CONJUNCTIONS.myriad_swords_pierce;
  }
  if (countSchool('flame') >= 2 || (hasId('meteor_pivot') && countSchool('flame') >= 1)) {
    return GRAND_CONJUNCTIONS.crimson_meteor_fall;
  }
  if (countRole('guard') >= 2 || (hasId('spirit_bell') && countRole('guard') >= 1)) {
    return GRAND_CONJUNCTIONS.golden_bell_bastion;
  }
  return GRAND_CONJUNCTIONS.triad_celestial_beam;
}
