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
    clearBonus: 10,
    groups: [{ kind: 'wisp', count: 8, interval: 0.78, delay: 0.25, hpScale: 0.58, speedScale: 0.9 }],
  },
  {
    wave: 2,
    title: '点墨成行',
    subtitle: '墨点渐密，偶见冲锋墨箭掠阵',
    isBossWave: false,
    clearBonus: 11,
    groups: [
      { kind: 'wisp', count: 10, interval: 0.72, delay: 0.25, hpScale: 0.68, speedScale: 0.92 },
      { kind: 'spear', count: 2, interval: 2.2, delay: 2.6, hpScale: 0.66, speedScale: 0.9 },
    ],
  },
  {
    wave: 3,
    title: '玄墨镇纸',
    subtitle: '首尊墨印首领降临阵前，借共鸣与天雷破印',
    isBossWave: true,
    bossName: '玄墨镇纸印',
    clearBonus: 16,
    groups: [
      { kind: 'wisp', count: 8, interval: 0.85, delay: 0.25, hpScale: 0.75, speedScale: 0.92 },
      { kind: 'boss', count: 1, interval: 1, delay: 2.0, hpScale: 0.48, speedScale: 0.88 },
      { kind: 'spear', count: 3, interval: 2.1, delay: 4.5, hpScale: 0.72, speedScale: 0.92 },
    ],
  },
  {
    wave: 4,
    title: '寒锋墨箭',
    subtitle: '冲锋墨箭与玄甲墨方协同推进',
    isBossWave: false,
    clearBonus: 12,
    groups: [
      { kind: 'wisp', count: 11, interval: 0.7, delay: 0.25, hpScale: 0.8, speedScale: 0.94 },
      { kind: 'spear', count: 4, interval: 1.5, delay: 1.8, hpScale: 0.78, speedScale: 0.94 },
      { kind: 'ward', count: 2, interval: 3.2, delay: 3.2, hpScale: 0.72, speedScale: 0.92 },
    ],
  },
  {
    wave: 5,
    title: '泼墨如潮',
    subtitle: '大股墨点四面涌来，范围器灵与共鸣大显身手',
    isBossWave: false,
    clearBonus: 13,
    groups: [
      { kind: 'wisp', count: 15, interval: 0.56, delay: 0.2, hpScale: 0.9, speedScale: 0.96 },
      { kind: 'spear', count: 5, interval: 1.4, delay: 2.2, hpScale: 0.88, speedScale: 0.96 },
      { kind: 'ward', count: 3, interval: 2.6, delay: 3.0, hpScale: 0.84, speedScale: 0.94 },
    ],
  },
  {
    wave: 6,
    title: '赤朱煞印',
    subtitle: '二阶墨印首领携玄甲亲卫压境',
    isBossWave: true,
    bossName: '赤朱煞印',
    clearBonus: 18,
    groups: [
      { kind: 'wisp', count: 14, interval: 0.65, delay: 0.25, hpScale: 1.02, speedScale: 0.98 },
      { kind: 'boss', count: 1, interval: 1, delay: 2.4, hpScale: 0.82, speedScale: 0.92 },
      { kind: 'ward', count: 3, interval: 2.8, delay: 3.8, hpScale: 0.95, speedScale: 0.96 },
      { kind: 'spear', count: 5, interval: 1.5, delay: 5.0, hpScale: 0.98, speedScale: 0.98 },
    ],
  },
];

const ENDLESS_BOSS_NAMES = [
  '太虚重墨印',
  '千劫玄印',
  '幽冥镇海印',
  '九霄破阵印',
  '无极墨尊',
] as const;

export function getWaveDef(waveNumber: number): WaveDef {
  if (waveNumber >= 1 && waveNumber <= WAVE_DEFS.length) {
    return WAVE_DEFS[waveNumber - 1];
  }
  const extra = Math.max(1, waveNumber - WAVE_DEFS.length);
  const isBossWave = waveNumber % 3 === 0;
  const bossTierIdx = Math.max(0, Math.floor(waveNumber / 3) - 3);
  const bossName = isBossWave
    ? `${ENDLESS_BOSS_NAMES[bossTierIdx % ENDLESS_BOSS_NAMES.length]}${bossTierIdx >= ENDLESS_BOSS_NAMES.length ? ` · ${Math.floor(bossTierIdx / ENDLESS_BOSS_NAMES.length) + 1}重` : ''}`
    : undefined;

  const hpBase = 1.05 * Math.pow(1.19, extra);
  const speedBase = Math.min(1.36, 0.98 + extra * 0.018);

  const groups: WaveDef['groups'] = [
    {
      kind: 'wisp',
      count: Math.min(46, 15 + extra * 2),
      interval: Math.max(0.28, 0.56 - extra * 0.016),
      delay: 0.2,
      hpScale: hpBase,
      speedScale: speedBase,
    },
    {
      kind: 'spear',
      count: Math.min(28, 6 + Math.floor(extra * 1.15)),
      interval: Math.max(0.46, 1.18 - extra * 0.03),
      delay: 1.3,
      hpScale: hpBase * 0.96,
      speedScale: Math.min(1.38, speedBase + 0.02),
    },
    {
      kind: 'ward',
      count: Math.min(18, 3 + Math.floor(extra * 0.75)),
      interval: Math.max(1.0, 2.2 - extra * 0.05),
      delay: 2.4,
      hpScale: hpBase * 1.02,
      speedScale: Math.min(1.22, 0.96 + extra * 0.012),
    },
  ];
  if (isBossWave) {
    const bossCount = waveNumber >= 15 ? 2 : 1;
    groups.push({
      kind: 'boss',
      count: bossCount,
      interval: 8.5,
      delay: 2.6,
      hpScale: hpBase * 0.88,
      speedScale: Math.min(1.16, 0.94 + extra * 0.01),
    });
  }
  return {
    wave: waveNumber,
    title: isBossWave ? `${bossName} · 第${waveNumber}波` : `无尽墨潮 · 第${waveNumber}波`,
    subtitle: isBossWave ? '巨型墨印首领降临，全力破印' : '无穷墨妖涌入大阵，砥砺器灵极境',
    isBossWave,
    bossName,
    clearBonus: 14 + Math.min(18, extra * 2),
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
