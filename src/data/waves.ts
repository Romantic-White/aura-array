import { PALETTE } from './palette.ts';
import type { EnemyDef, EnemyKind, PassiveDef, PassiveId, WaveDef } from '../types/game.ts';

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  wisp: {
    kind: 'wisp',
    name: '墨点',
    baseHp: 32,
    speed: 58,
    radius: 10,
    damage: 6,
    reward: 1,
    armor: 0,
    knockbackResist: 0.1,
  },
  spear: {
    kind: 'spear',
    name: '冲锋墨箭',
    baseHp: 46,
    speed: 74,
    radius: 12,
    damage: 9,
    reward: 2,
    armor: 0,
    knockbackResist: 0.25,
  },
  ward: {
    kind: 'ward',
    name: '玄甲墨方',
    baseHp: 125,
    speed: 37,
    radius: 16,
    damage: 14,
    reward: 3,
    armor: 5,
    knockbackResist: 0.65,
  },
  boss: {
    kind: 'boss',
    name: '墨印首领',
    baseHp: 740,
    speed: 26,
    radius: 28,
    damage: 28,
    reward: 14,
    armor: 8,
    knockbackResist: 0.9,
  },
};

export const WAVE_DEFS: WaveDef[] = [
  {
    wave: 1,
    title: '初墨试阵',
    subtitle: '零星墨点自纸缘渗入，试探阵眼灵机',
    isBossWave: false,
    clearBonus: 8,
    groups: [{ kind: 'wisp', count: 9, interval: 0.78, delay: 0.3, hpScale: 0.82, speedScale: 1.06 }],
  },
  {
    wave: 2,
    title: '点墨成行',
    subtitle: '墨点渐密，偶见墨箭掠阵',
    isBossWave: false,
    clearBonus: 9,
    groups: [
      { kind: 'wisp', count: 11, interval: 0.72, delay: 0.25, hpScale: 0.96, speedScale: 1.06 },
      { kind: 'spear', count: 3, interval: 1.85, delay: 2.8, hpScale: 0.92, speedScale: 1.02 },
    ],
  },
  {
    wave: 3,
    title: '寒锋墨箭',
    subtitle: '冲锋墨箭成群突刺，留意控场减速与天雷落阵',
    isBossWave: false,
    clearBonus: 10,
    groups: [
      { kind: 'wisp', count: 10, interval: 0.72, delay: 0.25, hpScale: 1.12, speedScale: 1.06 },
      { kind: 'spear', count: 6, interval: 1.2, delay: 1.8, hpScale: 1.02, speedScale: 1.04 },
    ],
  },
  {
    wave: 4,
    title: '玄甲初现',
    subtitle: '重甲墨方缓步压阵，需穿透或易伤破防',
    isBossWave: false,
    clearBonus: 9,
    groups: [
      { kind: 'wisp', count: 12, interval: 0.8, delay: 0.3, hpScale: 1.25, speedScale: 1.02 },
      { kind: 'ward', count: 4, interval: 2.8, delay: 2.4, hpScale: 1.0, speedScale: 1.0 },
      { kind: 'spear', count: 5, interval: 1.6, delay: 4.5, hpScale: 1.15, speedScale: 1.02 },
    ],
  },
  {
    wave: 5,
    title: '墨印初临',
    subtitle: '首尊墨印首领携墨点压境，试金三环协同',
    isBossWave: true,
    clearBonus: 14,
    groups: [
      { kind: 'wisp', count: 14, interval: 0.75, delay: 0.3, hpScale: 1.35, speedScale: 1.04 },
      { kind: 'boss', count: 1, interval: 1, delay: 3.2, hpScale: 1.0, speedScale: 1.0 },
      { kind: 'spear', count: 6, interval: 1.7, delay: 5.5, hpScale: 1.25, speedScale: 1.04 },
    ],
  },
  {
    wave: 6,
    title: '泼墨如潮',
    subtitle: '大股墨点四面涌来，涌泉与范围器灵大显身手',
    isBossWave: false,
    clearBonus: 10,
    groups: [
      { kind: 'wisp', count: 24, interval: 0.5, delay: 0.25, hpScale: 1.5, speedScale: 1.06 },
      { kind: 'ward', count: 4, interval: 2.6, delay: 3.0, hpScale: 1.25, speedScale: 1.02 },
    ],
  },
  {
    wave: 7,
    title: '疾箭穿林',
    subtitle: '双波冲锋墨箭交错突进',
    isBossWave: false,
    clearBonus: 10,
    groups: [
      { kind: 'spear', count: 14, interval: 0.85, delay: 0.4, hpScale: 1.55, speedScale: 1.08 },
      { kind: 'wisp', count: 14, interval: 0.75, delay: 2.2, hpScale: 1.6, speedScale: 1.06 },
      { kind: 'ward', count: 3, interval: 3.0, delay: 4.5, hpScale: 1.35, speedScale: 1.04 },
    ],
  },
  {
    wave: 8,
    title: '重方镇岳',
    subtitle: '玄甲墨方列阵逼近，配合雷霜与三环交汇破甲',
    isBossWave: false,
    clearBonus: 11,
    groups: [
      { kind: 'ward', count: 9, interval: 1.6, delay: 0.5, hpScale: 1.55, speedScale: 1.05 },
      { kind: 'wisp', count: 18, interval: 0.65, delay: 1.6, hpScale: 1.75, speedScale: 1.08 },
    ],
  },
  {
    wave: 9,
    title: '墨风合围',
    subtitle: '三类墨妖齐发，检验全阵火力与护体循环',
    isBossWave: false,
    clearBonus: 12,
    groups: [
      { kind: 'wisp', count: 20, interval: 0.55, delay: 0.25, hpScale: 1.95, speedScale: 1.1 },
      { kind: 'spear', count: 12, interval: 0.95, delay: 1.5, hpScale: 1.85, speedScale: 1.1 },
      { kind: 'ward', count: 7, interval: 1.9, delay: 2.8, hpScale: 1.75, speedScale: 1.06 },
    ],
  },
  {
    wave: 10,
    title: '玄印镇纸',
    subtitle: '高阶墨印首领率玄甲亲卫强攻阵眼',
    isBossWave: true,
    clearBonus: 16,
    groups: [
      { kind: 'ward', count: 6, interval: 2.1, delay: 0.4, hpScale: 1.95, speedScale: 1.06 },
      { kind: 'boss', count: 1, interval: 1, delay: 3.0, hpScale: 1.85, speedScale: 1.04 },
      { kind: 'spear', count: 12, interval: 1.05, delay: 4.0, hpScale: 2.0, speedScale: 1.1 },
      { kind: 'wisp', count: 18, interval: 0.65, delay: 6.0, hpScale: 2.1, speedScale: 1.1 },
    ],
  },
  {
    wave: 11,
    title: '狂墨倾盆',
    subtitle: '密集成群的墨点与墨箭如骤雨倾泻',
    isBossWave: false,
    clearBonus: 12,
    groups: [
      { kind: 'wisp', count: 32, interval: 0.38, delay: 0.2, hpScale: 2.35, speedScale: 1.13 },
      { kind: 'spear', count: 14, interval: 0.85, delay: 2.0, hpScale: 2.25, speedScale: 1.13 },
    ],
  },
  {
    wave: 12,
    title: '铁壁墨城',
    subtitle: '厚甲墨方与快箭交替推进',
    isBossWave: false,
    clearBonus: 13,
    groups: [
      { kind: 'ward', count: 12, interval: 1.3, delay: 0.4, hpScale: 2.35, speedScale: 1.08 },
      { kind: 'spear', count: 14, interval: 0.9, delay: 2.6, hpScale: 2.45, speedScale: 1.14 },
      { kind: 'wisp', count: 18, interval: 0.55, delay: 4.5, hpScale: 2.5, speedScale: 1.13 },
    ],
  },
  {
    wave: 13,
    title: '千锋齐发',
    subtitle: '高速冲锋墨箭为主力，慎防阵眼瞬破',
    isBossWave: false,
    clearBonus: 14,
    groups: [
      { kind: 'spear', count: 24, interval: 0.55, delay: 0.3, hpScale: 2.75, speedScale: 1.18 },
      { kind: 'ward', count: 8, interval: 1.75, delay: 1.8, hpScale: 2.65, speedScale: 1.1 },
      { kind: 'wisp', count: 20, interval: 0.5, delay: 3.5, hpScale: 2.75, speedScale: 1.15 },
    ],
  },
  {
    wave: 14,
    title: '万墨压境',
    subtitle: '终章前夕的全域妖潮，借三合一升阶定胜局',
    isBossWave: false,
    clearBonus: 15,
    groups: [
      { kind: 'wisp', count: 30, interval: 0.42, delay: 0.25, hpScale: 3.1, speedScale: 1.17 },
      { kind: 'ward', count: 12, interval: 1.35, delay: 1.2, hpScale: 3.0, speedScale: 1.12 },
      { kind: 'spear', count: 18, interval: 0.72, delay: 2.4, hpScale: 3.05, speedScale: 1.18 },
    ],
  },
  {
    wave: 15,
    title: '太虚墨印 · 终演',
    subtitle: '双印镇纸与漫天妖潮齐至，破此一劫即证阵道大成',
    isBossWave: true,
    clearBonus: 24,
    groups: [
      { kind: 'wisp', count: 28, interval: 0.45, delay: 0.3, hpScale: 3.35, speedScale: 1.18 },
      { kind: 'boss', count: 1, interval: 1, delay: 2.5, hpScale: 3.25, speedScale: 1.08 },
      { kind: 'ward', count: 10, interval: 1.5, delay: 3.5, hpScale: 3.25, speedScale: 1.12 },
      { kind: 'spear', count: 18, interval: 0.8, delay: 5.0, hpScale: 3.3, speedScale: 1.18 },
      { kind: 'boss', count: 1, interval: 1, delay: 11.5, hpScale: 2.9, speedScale: 1.1 },
    ],
  },
];

export function getWaveDef(waveNumber: number): WaveDef {
  if (waveNumber >= 1 && waveNumber <= WAVE_DEFS.length) {
    return WAVE_DEFS[waveNumber - 1];
  }
  const extra = Math.max(1, waveNumber - WAVE_DEFS.length);
  const isBossWave = waveNumber % 5 === 0;
  const hpBase = 3.5 * Math.pow(1.24, extra);
  const speedBase = Math.min(1.42, 1.18 + extra * 0.018);
  const groups: WaveDef['groups'] = [
    {
      kind: 'wisp',
      count: Math.min(48, 24 + extra * 2),
      interval: Math.max(0.28, 0.44 - extra * 0.01),
      delay: 0.25,
      hpScale: hpBase,
      speedScale: speedBase,
    },
    {
      kind: 'spear',
      count: Math.min(30, 14 + extra),
      interval: Math.max(0.45, 0.78 - extra * 0.015),
      delay: 1.4,
      hpScale: hpBase * 0.98,
      speedScale: speedBase + 0.03,
    },
    {
      kind: 'ward',
      count: Math.min(20, 8 + Math.floor(extra * 0.8)),
      interval: Math.max(0.95, 1.45 - extra * 0.02),
      delay: 2.4,
      hpScale: hpBase * 1.05,
      speedScale: Math.min(1.26, 1.1 + extra * 0.01),
    },
  ];
  if (isBossWave) {
    groups.push({
      kind: 'boss',
      count: 1 + Math.floor(extra / 10),
      interval: 7.5,
      delay: 3.0,
      hpScale: hpBase * 1.12,
      speedScale: Math.min(1.22, 1.08 + extra * 0.01),
    });
  }
  return {
    wave: waveNumber,
    title: isBossWave ? `无尽墨印 · 第${waveNumber}重` : `无尽演阵 · 第${waveNumber}重`,
    subtitle: isBossWave ? '墨印首领再临无尽纸海' : '无穷墨妖涌入大阵，砥砺器灵极境',
    isBossWave,
    clearBonus: 16 + Math.min(16, extra * 2),
    groups,
  };
}

export const PASSIVE_DEFS: Record<PassiveId, PassiveDef> = {
  haste_all: {
    id: 'haste_all',
    name: '灵枢急转',
    description: '全场器灵施法速度 +14%，且三环转速略微加快。',
    accent: PALETTE.celadon,
    maxStacks: 4,
  },
  opposition_edge: {
    id: 'opposition_edge',
    name: '对角锋芒',
    description: '对角连携光丝伤害 +45%，并附加短暂减速。',
    accent: PALETTE.cinnabar,
    maxStacks: 3,
  },
  core_fortify: {
    id: 'core_fortify',
    name: '阵眼固本',
    description: '阵眼最大灵力 +30，立即回复 35 点灵力并获得 20 点护盾。',
    accent: PALETTE.jade,
    maxStacks: 4,
  },
  alignment_echo: {
    id: 'alignment_echo',
    name: '三环共振',
    description: '三环交汇触发的涌泉流星数量 +3，且交汇冷却缩短 20%。',
    accent: PALETTE.gold,
    maxStacks: 3,
  },
  essence_flow: {
    id: 'essence_flow',
    name: '灵石涌泉',
    description: '每波结算额外获得 +4 灵石，且商店刷新费用 -1（最低为 1）。',
    accent: PALETTE.amber,
    maxStacks: 3,
  },
  taiji_flux: {
    id: 'taiji_flux',
    name: '太极流转',
    description: '三才三角与阴阳合璧威力 +40%，阵眼周期护盾更厚。',
    accent: PALETTE.violet,
    maxStacks: 3,
  },
  frost_bite: {
    id: 'frost_bite',
    name: '玄霜裂墨',
    description: '处于减速或易伤状态的墨妖，承受所有伤害额外 +22%。',
    accent: PALETTE.frost,
    maxStacks: 3,
  },
  crit_resonance: {
    id: 'crit_resonance',
    name: '器灵玄光',
    description: '全场器灵基础伤害 +18%，并提升投射物飞行速度。',
    accent: PALETTE.cinnabar,
    maxStacks: 4,
  },
  sword_split: {
    id: 'sword_split',
    name: '剑意分裂',
    description: '攻伐器灵投射物首次命中时，额外分裂出寻敌青瓷剑气追击。',
    accent: PALETTE.celadon,
    maxStacks: 3,
  },
  triple_echo: {
    id: 'triple_echo',
    name: '三环双发',
    description: '每次「三环交汇」额外追加一波鎏金齐射，并为阵眼回复 8 点灵力。',
    accent: PALETTE.gold,
    maxStacks: 3,
  },
  bounty_kill: {
    id: 'bounty_kill',
    name: '击破生灵石',
    description: '每击破 5 名墨妖额外凝出 +2 灵石，中后期滚雪球招募更畅快。',
    accent: PALETTE.amber,
    maxStacks: 3,
  },
  thunder_chain: {
    id: 'thunder_chain',
    name: '雷击连环',
    description: '释放主动技「阵眼天雷」时，自动向周围敌群连锁追加 2 道副天雷。',
    accent: PALETTE.violet,
    maxStacks: 3,
  },
  shield_thorns: {
    id: 'shield_thorns',
    name: '护盾反震',
    description: '阵眼或护盾受击时立刻迸发金纹震波，震退并重创四周所有墨妖。',
    accent: PALETTE.jade,
    maxStacks: 3,
  },
};

export const PASSIVE_LIST: PassiveDef[] = Object.values(PASSIVE_DEFS);
