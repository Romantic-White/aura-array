import { PALETTE } from './palette.ts';
import type { SpiritDef, SpiritId } from '../types/game.ts';

export const SPIRIT_DEFS: SpiritDef[] = [
  // ==================== 攻伐类 (4) ====================
  {
    id: 'celadon_sword',
    name: '青瓷飞剑',
    title: '寻影穿云',
    shortRole: '追踪穿透剑气',
    category: 'attack',
    cost: 4,
    cooldown: 1.05,
    basePower: 22,
    range: 410,
    description: '御出寻敌青瓷剑气，沿弧线追踪并穿透墨妖。',
    tierNote: '升阶增加齐射剑数与穿透层数',
    visual: {
      primary: PALETTE.celadon,
      secondary: PALETTE.jade,
      petals: 3,
      motif: 'celadon_sword',
    },
  },
  {
    id: 'cinnabar_spring',
    name: '朱砂涌泉',
    title: '散星流火',
    shortRole: '环形群伤星雨',
    category: 'attack',
    cost: 4,
    cooldown: 1.35,
    basePower: 14,
    range: 340,
    description: '向外喷涌环形朱砂灵星，擅长清扫成群墨点。',
    tierNote: '升阶增加喷涌星瓣数量与灵星威力',
    visual: {
      primary: PALETTE.cinnabar,
      secondary: PALETTE.gold,
      petals: 8,
      motif: 'cinnabar_spring',
    },
  },
  {
    id: 'meteor_pivot',
    name: '流星灵枢',
    title: '弧星坠阵',
    shortRole: '锁敌范围爆伤',
    category: 'attack',
    cost: 5,
    cooldown: 1.7,
    basePower: 38,
    range: 430,
    description: '抛出弧形鎏金流星，锁敌坠落并引发范围震荡。',
    tierNote: '升阶扩大星坠震荡半径与爆发伤害',
    visual: {
      primary: PALETTE.gold,
      secondary: PALETTE.amber,
      petals: 4,
      motif: 'meteor_pivot',
    },
  },
  {
    id: 'flame_wheel',
    name: '炽焰星轮',
    title: '横扫弯月',
    shortRole: '宽幅横扫月刃',
    category: 'attack',
    cost: 5,
    cooldown: 1.45,
    basePower: 30,
    range: 360,
    description: '挥出宽幅炽焰月刃，大范围横扫路径上的墨妖。',
    tierNote: '升阶放宽月刃幅面并追加双月齐飞',
    visual: {
      primary: '#cf572c',
      secondary: PALETTE.gold,
      petals: 6,
      motif: 'flame_wheel',
    },
  },

  // ==================== 控场类 (4) ====================
  {
    id: 'frost_halo',
    name: '玄冰光环',
    title: '六棱凝霜',
    shortRole: '群体冰缓控场',
    category: 'control',
    cost: 4,
    cooldown: 2.1,
    basePower: 16,
    range: 195,
    description: '扩散六角玄冰阵纹，冻伤周围墨妖并显著减速。',
    tierNote: '升阶扩大霜环覆盖半径并加深减速',
    visual: {
      primary: PALETTE.frost,
      secondary: '#7da9d1',
      petals: 6,
      motif: 'frost_halo',
    },
  },
  {
    id: 'taiji_yin',
    name: '太极阴核',
    title: '玄涡牵引',
    shortRole: '聚怪牵引减速',
    category: 'control',
    cost: 5,
    cooldown: 2.0,
    basePower: 15,
    range: 220,
    description: '展开太阴漩涡牵引并迟滞妖潮；与太极阳核共鸣触发阴阳合璧。',
    tierNote: '升阶强化漩涡吸力与阴阳合璧威力',
    visual: {
      primary: '#2d4b6a',
      secondary: PALETTE.frost,
      petals: 2,
      motif: 'taiji_yin',
    },
  },
  {
    id: 'taiji_yang',
    name: '太极阳核',
    title: '鎏金震退',
    shortRole: '击退破防易伤',
    category: 'control',
    cost: 5,
    cooldown: 2.05,
    basePower: 20,
    range: 220,
    description: '迸发太阳金波击退墨妖并施加易伤；与太极阴核触发阴阳合璧。',
    tierNote: '升阶提升击退力度、易伤倍率与合璧爆发',
    visual: {
      primary: PALETTE.gold,
      secondary: PALETTE.cinnabar,
      petals: 8,
      motif: 'taiji_yang',
    },
  },
  {
    id: 'violet_thunder',
    name: '紫霄雷印',
    title: '折雷连锁',
    shortRole: '连锁弹射天雷',
    category: 'control',
    cost: 5,
    cooldown: 1.5,
    basePower: 25,
    range: 370,
    description: '降下折线紫霄天雷，在多名墨妖之间高速连锁弹射。',
    tierNote: '升阶大幅增加雷链弹射目标与单跳伤害',
    visual: {
      primary: PALETTE.violet,
      secondary: '#a884d4',
      petals: 8,
      motif: 'violet_thunder',
    },
  },

  // ==================== 护体增幅类 (4) ====================
  {
    id: 'star_wing',
    name: '星轨光翼',
    title: '邻位迅流',
    shortRole: '左右邻位提速',
    category: 'support',
    cost: 4,
    cooldown: 1.55,
    basePower: 14,
    range: 340,
    description: '为同环左右相邻槽位提供施法提速，并发射双羽灵矢。',
    tierNote: '升阶提升邻位提速至 28% / 45% / 65%',
    visual: {
      primary: PALETTE.celadon,
      secondary: PALETTE.gold,
      petals: 4,
      motif: 'star_wing',
    },
  },
  {
    id: 'aegis_seal',
    name: '玄盾法印',
    title: '弧盾御敌',
    shortRole: '旋转护盾挡怪',
    category: 'support',
    cost: 4,
    cooldown: 2.6,
    basePower: 22,
    range: 140,
    description: '环绕槽位展开旋转几何护盾，撞击阻挡并震伤墨妖，周期补充阵眼护盾。',
    tierNote: '升阶加宽盾弧、强化撞击反伤与阵眼护盾',
    visual: {
      primary: PALETTE.frost,
      secondary: PALETTE.gold,
      petals: 6,
      motif: 'aegis_seal',
    },
  },
  {
    id: 'lotus_plate',
    name: '青莲阵盘',
    title: '润脉净墨',
    shortRole: '阵眼回血净墨',
    category: 'support',
    cost: 5,
    cooldown: 3.1,
    basePower: 16,
    range: 240,
    description: '周期回复阵眼灵力并荡出净墨涟漪，击伤近身妖物。',
    tierNote: '升阶提高阵眼回复量与青莲净墨范围',
    visual: {
      primary: PALETTE.celadon,
      secondary: '#86c6b8',
      petals: 8,
      motif: 'lotus_plate',
    },
  },
  {
    id: 'tri_instrument',
    name: '聚灵三仪',
    title: '共鸣倍增',
    shortRole: '放大共鸣伤害',
    category: 'support',
    cost: 6,
    cooldown: 1.85,
    basePower: 18,
    range: 360,
    description: '大幅增幅对角连携、三才三角与三环交汇伤害，并释放聚灵光球。',
    tierNote: '升阶提升全场几何共鸣增幅至 +30% / +55% / +85%',
    visual: {
      primary: PALETTE.gold,
      secondary: PALETTE.violet,
      petals: 3,
      motif: 'tri_instrument',
    },
  },
];

export const SPIRIT_MAP: Record<SpiritId, SpiritDef> = Object.fromEntries(
  SPIRIT_DEFS.map((def) => [def.id, def])
) as Record<SpiritId, SpiritDef>;

export function getTierPowerScale(tier: 1 | 2 | 3): number {
  if (tier === 2) return 1.85;
  if (tier === 3) return 3.35;
  return 1;
}

export function getTierCooldownScale(tier: 1 | 2 | 3): number {
  if (tier === 2) return 0.88;
  if (tier === 3) return 0.74;
  return 1;
}

export function getStarWingHaste(tier: 1 | 2 | 3): number {
  if (tier === 2) return 0.45;
  if (tier === 3) return 0.65;
  return 0.28;
}

export function getTriInstrumentAmp(tier: 1 | 2 | 3): number {
  if (tier === 2) return 0.55;
  if (tier === 3) return 0.85;
  return 0.3;
}
