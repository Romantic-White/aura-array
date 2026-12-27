import { PALETTE } from './palette.ts';
import type {
  BossArchetype,
  EnemyDef,
  EnemyKind,
  PassiveDef,
  PassiveId,
  WaveDef,
} from '../types/game.ts';

export interface BossArchetypeDef {
  id: BossArchetype;
  name: string;
  tag: string;
  accentColor: string;
  summary: string;
  counterTip: string;
  baseShieldRatio: number;
}

export const BOSS_ARCHETYPE_DEFS: Record<BossArchetype, BossArchetypeDef> = {
  seal_warden: {
    id: 'seal_warden',
    name: '玄墨镇纸印',
    tag: '召卫',
    accentColor: '#3a3531',
    summary: '厚重古墨大印，周期召唤墨点与玄甲亲卫拱卫压阵；血量跌破 {66%} / {33%} 震出护印墨潮。',
    counterTip: '以范围群伤与 [对角连携] [激光] 快速清理护卫，配合 [蚀甲] 与 [易伤] 直破主印。',
    baseShieldRatio: 0,
  },
  crimson_tyrant: {
    id: 'crimson_tyrant',
    name: '赤朱煞印',
    tag: '狂锋',
    accentColor: PALETTE.cinnabar,
    summary: '暴烈朱砂煞印，周期蓄力猛冲并抛掷赤煞 [自爆] 符突击 [阵眼]；阶段爆发连掷双符。',
    counterTip: '借 [玄冰] [减速] 与 [翠竹灵障] 拖住冲锋，点爆赤煞符 [引爆] 反炸首领本体。',
    baseShieldRatio: 0,
  },
  abyssal_sovereign: {
    id: 'abyssal_sovereign',
    name: '幽冥裂阵尊',
    tag: '裂盾',
    accentColor: PALETTE.violet,
    summary: '高阶幽冥大印，自带厚重裂阵 [护盾] 并召唤青瘴巫灯 [回血]；阶段爆发重新举盾。',
    counterTip: '优先集火 [破盾] 触发 {2×} [易伤] 窗口，并用 [阵眼天雷] 瞬秒巫灯断其续航。',
    baseShieldRatio: 0.42,
  },
};

export const BOSS_ARCHETYPE_CYCLE: BossArchetype[] = [
  'seal_warden',
  'crimson_tyrant',
  'abyssal_sovereign',
];

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  wisp: {
    kind: 'wisp',
    name: '墨点游魂',
    tag: '成群',
    accentColor: PALETTE.ink,
    summary: '成群涌向 [阵眼] 的水墨点，单只脆弱但数量庞大。',
    counterTip: '用 [朱砂涌泉]、[回旋剑符] 或 [对角连携] [激光] 成片清扫。',
    baseHp: 30,
    speed: 58,
    radius: 10,
    damage: 6,
    reward: 1,
    armor: 0,
    knockbackResist: 0.1,
  },
  spear: {
    kind: 'spear',
    name: '赤羽墨箭',
    tag: '突刺',
    accentColor: PALETTE.cinnabar,
    summary: '逼近外环后蓄力 {0.55s} 锁定 [阵眼] 高速直刺；蓄力或冲锋时击破触发 [破锋]。',
    counterTip: '用 [翠竹灵障] [竹篱] 弹反冲锋，或借 [追踪] [飞剑] 与 [阵眼天雷] 截杀。',
    baseHp: 46,
    speed: 70,
    radius: 12,
    damage: 9,
    reward: 2,
    armor: 0,
    knockbackResist: 0.22,
  },
  ward: {
    kind: 'ward',
    name: '玄甲镇碑',
    tag: '重甲',
    accentColor: '#4c4945',
    summary: '重甲古墨石碑，血厚甲高且极难 [击退]，稳步碾压推进。',
    counterTip: '用 [墨毒幽莲] [蚀甲]、[太极阳核] [易伤] 或高单伤 [流星] 逐个瓦解。',
    baseHp: 130,
    speed: 36,
    radius: 16,
    damage: 14,
    reward: 3,
    armor: 6,
    knockbackResist: 0.68,
  },
  splitter: {
    kind: 'splitter',
    name: '子母墨茧',
    tag: '分裂',
    accentColor: '#6d4fa1',
    summary: '饱含子体的墨茧，击破瞬间 [分裂] 出 {3} 只迅捷小墨蛉扑向 [阵眼]。',
    counterTip: '在外环借范围 [引爆]、[链雷] 或 [灼墨] 殉燃连同子体一并清扫。',
    baseHp: 74,
    speed: 47,
    radius: 14,
    damage: 10,
    reward: 3,
    armor: 1,
    knockbackResist: 0.3,
  },
  healer: {
    kind: 'healer',
    name: '青瘴巫灯',
    tag: '疗愈',
    accentColor: PALETTE.celadon,
    summary: '停驻外环每 {2.8s} 治疗周围妖群；击杀爆出 [净墨] 青环反伤友妖并赏 {+4} [灵石]。',
    counterTip: '优先以 [追踪] 器灵或 [阵眼天雷] 点杀，断奶同时借反爆重创敌群。',
    baseHp: 68,
    speed: 48,
    radius: 14,
    damage: 8,
    reward: 4,
    armor: 1,
    knockbackResist: 0.3,
  },
  shielder: {
    kind: 'shielder',
    name: '金钟墨傀',
    tag: '破盾',
    accentColor: PALETTE.gold,
    summary: '身覆独立金钟 [护盾]，有盾期间减伤 {60%}；[破盾] 触发顿帧与 {3s} {2×} [易伤]。',
    counterTip: '以高频 [飞剑]、[寒晶折镜] [折射] 分束或 [链雷] 快速 [破盾] 瞬秒。',
    baseHp: 95,
    baseShield: 54,
    speed: 42,
    radius: 16,
    damage: 12,
    reward: 4,
    armor: 3,
    knockbackResist: 0.55,
  },
  blinker: {
    kind: 'blinker',
    name: '影墨折鬼',
    tag: '闪现',
    accentColor: '#465878',
    summary: '每 {3.2s} 向前瞬闪 {68px} 越过外环；受控时击杀触发「诛影」额外赏 [灵石]。',
    counterTip: '用 [玄冰] [减速]、[冻结] 或 [伏雷镇杵] [麻痹] 封住闪现触发额外赏赐。',
    baseHp: 56,
    speed: 62,
    radius: 12,
    damage: 10,
    reward: 3,
    armor: 0,
    knockbackResist: 0.2,
  },
  bomber: {
    kind: 'bomber',
    name: '赤煞自爆符',
    tag: '自爆',
    accentColor: '#d4482f',
    summary: '疾冲撞击 [阵眼] 伤害极高；半路提前击破触发超大 [殉爆] 反炸周围所有妖物。',
    counterTip: '趁其混入密集妖潮时抢先点爆，一发 [殉爆] 清扫整片敌群。',
    baseHp: 38,
    speed: 78,
    radius: 13,
    damage: 22,
    reward: 3,
    armor: 0,
    knockbackResist: 0.15,
  },
  treasure: {
    kind: 'treasure',
    name: '鎏金藏宝匣',
    tag: '奇珍',
    accentColor: '#d9a036',
    summary: '沿外环限时横穿的秘宝金匣，绝不伤 [阵眼]；逃逸前击碎爆出漫天 [灵石] 雨。',
    counterTip: '出现瞬间立刻砸 [阵眼天雷] 或调转环向集火，爆出 {+8~14} 飞舞 [灵石]。',
    baseHp: 118,
    speed: 52,
    radius: 17,
    damage: 0,
    reward: 10,
    armor: 2,
    knockbackResist: 0.95,
  },
  boss: {
    kind: 'boss',
    name: '墨印首领',
    tag: '首领',
    accentColor: '#a8281c',
    summary: '三大机制轮换巨型古印：玄墨镇纸印（召卫）、赤朱煞印（冲锋抛符）、幽冥裂阵尊（裂盾疗愈）。',
    counterTip: '留好 [阵眼天雷] 与 [三环交汇] 应对 {66%} / {33%} 阶段爆发，破印额外赏 {+6} [道韵]。',
    baseHp: 740,
    speed: 26,
    radius: 28,
    damage: 28,
    reward: 14,
    armor: 8,
    knockbackResist: 0.88,
  },
};

export const WAVE_DEFS: WaveDef[] = [
  {
    wave: 1,
    title: '初墨试阵',
    subtitle: '游魂试阵、墨箭初现，更有鎏金藏宝匣掠过外环！',
    isBossWave: false,
    clearBonus: 10,
    groups: [
      { kind: 'wisp', count: 8, interval: 0.78, delay: 0.25, hpScale: 0.58, speedScale: 0.9 },
      { kind: 'spear', count: 2, interval: 2.4, delay: 2.5, hpScale: 0.58, speedScale: 0.9 },
      { kind: 'treasure', count: 1, interval: 1, delay: 3.4, hpScale: 0.65, speedScale: 0.95 },
    ],
  },
  {
    wave: 2,
    title: '茧裂赤煞',
    subtitle: '子母墨茧裂变与赤煞自爆符登场，抢先点爆横扫墨潮！',
    isBossWave: false,
    clearBonus: 11,
    groups: [
      { kind: 'wisp', count: 9, interval: 0.72, delay: 0.25, hpScale: 0.68, speedScale: 0.92 },
      { kind: 'splitter', count: 2, interval: 2.8, delay: 1.8, hpScale: 0.68, speedScale: 0.92 },
      { kind: 'bomber', count: 2, interval: 2.8, delay: 3.2, hpScale: 0.66, speedScale: 0.92 },
      { kind: 'spear', count: 3, interval: 1.9, delay: 2.4, hpScale: 0.68, speedScale: 0.92 },
    ],
  },
  {
    wave: 3,
    title: '玄墨镇纸',
    subtitle: '首尊首领「玄墨镇纸印」携青瘴巫灯与镇碑压境！',
    isBossWave: true,
    bossName: BOSS_ARCHETYPE_DEFS.seal_warden.name,
    bossArchetype: 'seal_warden',
    clearBonus: 16,
    groups: [
      { kind: 'wisp', count: 8, interval: 0.85, delay: 0.25, hpScale: 0.76, speedScale: 0.92 },
      {
        kind: 'boss',
        count: 1,
        interval: 1,
        delay: 2.0,
        hpScale: 0.5,
        speedScale: 0.88,
        bossArchetype: 'seal_warden',
      },
      { kind: 'ward', count: 2, interval: 3.0, delay: 3.2, hpScale: 0.72, speedScale: 0.92 },
      { kind: 'healer', count: 1, interval: 1, delay: 3.8, hpScale: 0.76, speedScale: 0.94 },
    ],
  },
  {
    wave: 4,
    title: '金钟影鬼',
    subtitle: '金钟墨傀举盾抗伤、影墨折鬼闪现逼阵，再遇藏宝金匣！',
    isBossWave: false,
    clearBonus: 12,
    groups: [
      { kind: 'wisp', count: 10, interval: 0.68, delay: 0.25, hpScale: 0.82, speedScale: 0.95 },
      { kind: 'shielder', count: 3, interval: 2.3, delay: 1.4, hpScale: 0.82, speedScale: 0.94 },
      { kind: 'blinker', count: 3, interval: 2.1, delay: 2.4, hpScale: 0.8, speedScale: 0.95 },
      { kind: 'bomber', count: 2, interval: 2.6, delay: 3.6, hpScale: 0.8, speedScale: 0.96 },
      { kind: 'treasure', count: 1, interval: 1, delay: 4.5, hpScale: 0.88, speedScale: 1.0 },
    ],
  },
  {
    wave: 5,
    title: '群妖合围',
    subtitle: '全特色妖物混编大潮，借破盾、殉爆与控场打出爽快连斩！',
    isBossWave: false,
    clearBonus: 14,
    groups: [
      { kind: 'wisp', count: 12, interval: 0.56, delay: 0.2, hpScale: 0.92, speedScale: 0.97 },
      { kind: 'splitter', count: 3, interval: 2.2, delay: 1.2, hpScale: 0.9, speedScale: 0.96 },
      { kind: 'healer', count: 2, interval: 3.0, delay: 2.0, hpScale: 0.9, speedScale: 0.96 },
      { kind: 'shielder', count: 2, interval: 2.6, delay: 2.6, hpScale: 0.92, speedScale: 0.96 },
      { kind: 'blinker', count: 3, interval: 2.0, delay: 3.2, hpScale: 0.9, speedScale: 0.98 },
      { kind: 'bomber', count: 3, interval: 2.2, delay: 3.8, hpScale: 0.9, speedScale: 0.98 },
    ],
  },
  {
    wave: 6,
    title: '赤朱煞印',
    subtitle: '暴烈首领「赤朱煞印」携金钟、巫灯与自爆符猛冲阵眼！',
    isBossWave: true,
    bossName: BOSS_ARCHETYPE_DEFS.crimson_tyrant.name,
    bossArchetype: 'crimson_tyrant',
    clearBonus: 18,
    groups: [
      { kind: 'wisp', count: 10, interval: 0.65, delay: 0.25, hpScale: 1.02, speedScale: 0.98 },
      {
        kind: 'boss',
        count: 1,
        interval: 1,
        delay: 2.2,
        hpScale: 0.84,
        speedScale: 0.92,
        bossArchetype: 'crimson_tyrant',
      },
      { kind: 'shielder', count: 2, interval: 2.8, delay: 3.2, hpScale: 0.98, speedScale: 0.96 },
      { kind: 'healer', count: 2, interval: 3.2, delay: 3.8, hpScale: 0.98, speedScale: 0.96 },
      { kind: 'bomber', count: 3, interval: 2.2, delay: 4.5, hpScale: 0.98, speedScale: 0.98 },
    ],
  },
];

export function getWaveDef(waveNumber: number): WaveDef {
  if (waveNumber >= 1 && waveNumber <= WAVE_DEFS.length) {
    return WAVE_DEFS[waveNumber - 1];
  }
  const extra = Math.max(1, waveNumber - WAVE_DEFS.length);
  const isBossWave = waveNumber % 3 === 0;
  const bossCycleIdx = Math.max(0, Math.floor(waveNumber / 3) - 1);
  const bossArchetype: BossArchetype | undefined = isBossWave
    ? BOSS_ARCHETYPE_CYCLE[bossCycleIdx % BOSS_ARCHETYPE_CYCLE.length]
    : undefined;
  const bossDef = bossArchetype ? BOSS_ARCHETYPE_DEFS[bossArchetype] : undefined;
  const cycleRank = Math.floor(bossCycleIdx / BOSS_ARCHETYPE_CYCLE.length);
  const bossName = bossDef
    ? cycleRank > 0
      ? `${bossDef.name} · ${cycleRank + 1}重`
      : bossDef.name
    : undefined;

  const hpBase = 1.06 * Math.pow(1.19, extra);
  const speedBase = Math.min(1.34, 0.98 + extra * 0.016);

  // Rotate featured special enemy pairings cleanly across endless waves
  const rotation = extra % 3;
  const groups: WaveDef['groups'] = [
    {
      kind: 'wisp',
      count: Math.min(36, 12 + extra * 2),
      interval: Math.max(0.3, 0.56 - extra * 0.015),
      delay: 0.2,
      hpScale: hpBase,
      speedScale: speedBase,
    },
    {
      kind: rotation === 0 ? 'spear' : rotation === 1 ? 'blinker' : 'splitter',
      count: Math.min(16, 4 + Math.floor(extra * 0.7)),
      interval: Math.max(0.65, 1.4 - extra * 0.03),
      delay: 1.1,
      hpScale: hpBase * 0.95,
      speedScale: Math.min(1.36, speedBase + 0.02),
    },
    {
      kind: rotation === 0 ? 'shielder' : rotation === 1 ? 'ward' : 'shielder',
      count: Math.min(12, 3 + Math.floor(extra * 0.5)),
      interval: Math.max(1.1, 2.1 - extra * 0.04),
      delay: 2.0,
      hpScale: hpBase * 1.0,
      speedScale: Math.min(1.22, 0.96 + extra * 0.012),
    },
    {
      kind: rotation === 2 ? 'bomber' : 'healer',
      count: Math.min(10, 2 + Math.floor(extra * 0.45)),
      interval: Math.max(1.25, 2.3 - extra * 0.04),
      delay: 2.8,
      hpScale: hpBase * 0.94,
      speedScale: speedBase,
    },
    {
      kind: rotation === 2 ? 'blinker' : 'bomber',
      count: Math.min(12, 3 + Math.floor(extra * 0.5)),
      interval: Math.max(1.0, 2.0 - extra * 0.03),
      delay: 3.4,
      hpScale: hpBase * 0.92,
      speedScale: Math.min(1.35, speedBase + 0.02),
    },
  ];

  // Every 2 waves spawn a golden Treasure Chest along the outer ring!
  if (waveNumber % 2 === 1) {
    groups.push({
      kind: 'treasure',
      count: 1,
      interval: 1,
      delay: 4.2,
      hpScale: hpBase * 0.95,
      speedScale: Math.min(1.18, 1.0 + extra * 0.01),
    });
  }

  if (isBossWave && bossArchetype) {
    const bossCount = waveNumber >= 15 ? 2 : 1;
    groups.push({
      kind: 'boss',
      count: bossCount,
      interval: 8.5,
      delay: 2.4,
      hpScale: hpBase * 0.88,
      speedScale: Math.min(1.16, 0.94 + extra * 0.01),
      bossArchetype,
    });
  }

  return {
    wave: waveNumber,
    title: isBossWave ? `${bossName} · 第${waveNumber}波` : `无尽墨潮 · 第${waveNumber}波`,
    subtitle: isBossWave
      ? bossDef?.summary ?? '巨型墨印首领降临，全力破印'
      : '十类墨妖轮番压境，破盾殉爆连斩制胜',
    isBossWave,
    bossName,
    bossArchetype,
    clearBonus: 14 + Math.min(18, extra * 2),
    groups,
  };
}

export const PASSIVE_DEFS: Record<PassiveId, PassiveDef> = {
  haste_all: {
    id: 'haste_all',
    name: '灵枢急转',
    description: '全场器灵 [提速] {+14%}，且三环转速同步加快。',
    accent: PALETTE.celadon,
    maxStacks: 4,
  },
  opposition_edge: {
    id: 'opposition_edge',
    name: '对角锋芒',
    description: '[对角连携] [激光] 伤害 {+45%}，并附加短暂 [减速]。',
    accent: PALETTE.cinnabar,
    maxStacks: 3,
  },
  core_fortify: {
    id: 'core_fortify',
    name: '阵眼固本',
    description: '[阵眼] 上限 {+30}，立刻 [回血] {+35} 并获 {+20} [护盾]。',
    accent: PALETTE.jade,
    maxStacks: 4,
  },
  alignment_echo: {
    id: 'alignment_echo',
    name: '三环共振',
    description: '[三环交汇] [流星] 数量 {+3}，交汇冷却缩短 {20%}。',
    accent: PALETTE.gold,
    maxStacks: 3,
  },
  essence_flow: {
    id: 'essence_flow',
    name: '灵石涌泉',
    description: '每波结算额外获得 {+4} [灵石]，换一批费用 {-1}。',
    accent: PALETTE.amber,
    maxStacks: 3,
  },
  taiji_flux: {
    id: 'taiji_flux',
    name: '太极流转',
    description: '[三才三角] 与 [阴阳合璧] 威力 {+40%}，[护盾] 更厚。',
    accent: PALETTE.violet,
    maxStacks: 3,
  },
  frost_bite: {
    id: 'frost_bite',
    name: '玄霜裂墨',
    description: '处于 [减速] 或 [易伤] 的墨妖，承受所有伤害 {+22%}。',
    accent: PALETTE.frost,
    maxStacks: 3,
  },
  crit_resonance: {
    id: 'crit_resonance',
    name: '器灵玄光',
    description: '全场器灵基础伤害 {+18%}，并加快弹道飞行速度。',
    accent: PALETTE.cinnabar,
    maxStacks: 4,
  },
  sword_split: {
    id: 'sword_split',
    name: '剑意分裂',
    description: '[攻伐] 弹道首次命中时，分裂出 [追踪] 青瓷 [剑气] 追击。',
    accent: PALETTE.celadon,
    maxStacks: 3,
  },
  triple_echo: {
    id: 'triple_echo',
    name: '三环双发',
    description: '[三环交汇] 额外追加 {+4} 颗 [流星]，并为 [阵眼] [回血] {+8}。',
    accent: PALETTE.gold,
    maxStacks: 3,
  },
  bounty_kill: {
    id: 'bounty_kill',
    name: '击破生灵石',
    description: '每击破 {5} 名墨妖额外生出 {+2} [灵石]，越战越富。',
    accent: PALETTE.amber,
    maxStacks: 3,
  },
  thunder_chain: {
    id: 'thunder_chain',
    name: '雷击连环',
    description: '释放 [阵眼天雷] 时，自动向周围追加 {2} 道 [副天雷]。',
    accent: PALETTE.violet,
    maxStacks: 3,
  },
  shield_thorns: {
    id: 'shield_thorns',
    name: '护盾反震',
    description: '[阵眼] 或 [护盾] 受击时迸发金纹震波，[击退] 并重创周围墨妖。',
    accent: PALETTE.jade,
    maxStacks: 3,
  },
  shop_expand: {
    id: 'shop_expand',
    name: '聚宝扩摊',
    description: '本局商坊招募槽位 {+1}（上限 {6} 格），且立刻赠 {+3} [灵石]。',
    accent: PALETTE.gold,
    maxStacks: 2,
  },

  // ==================== 5 项无限叠加 · 无极阵道秘印 ====================
  endless_power: {
    id: 'endless_power',
    name: '无极威压',
    description: '全场器灵基础 [伤害] {+12%}（可无限叠加）。',
    accent: PALETTE.cinnabar,
    maxStacks: 999,
    infinite: true,
  },
  endless_haste: {
    id: 'endless_haste',
    name: '无极疾转',
    description: '全场器灵 [提速] {+8%}（可无限叠加）。',
    accent: PALETTE.celadon,
    maxStacks: 999,
    infinite: true,
  },
  endless_synergy: {
    id: 'endless_synergy',
    name: '无极共鸣',
    description: '几何阵法、套装与跨环交会 [伤害] {+18%}（可无限叠加）。',
    accent: PALETTE.violet,
    maxStacks: 999,
    infinite: true,
  },
  endless_core: {
    id: 'endless_core',
    name: '无极阵眼',
    description: '[阵眼] 上限 {+30}，立刻 [回血] {+40} 并获 {+25} [护盾]（可无限叠加）。',
    accent: PALETTE.jade,
    maxStacks: 999,
    infinite: true,
  },
  endless_fortune: {
    id: 'endless_fortune',
    name: '聚宝灵泉',
    description: '立刻获 {+10} [灵石]，此后每波结算额外 {+2} [灵石]（可无限叠加）。',
    accent: PALETTE.gold,
    maxStacks: 999,
    infinite: true,
  },
};

export const PASSIVE_LIST: PassiveDef[] = Object.values(PASSIVE_DEFS);
