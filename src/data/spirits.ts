import { PALETTE } from './palette.ts';
import type { SpiritDef, SpiritId } from '../types/game.ts';

export const SPIRIT_DEFS: SpiritDef[] = [
  // ==================== 攻伐类 (4) ====================
  {
    id: 'celadon_sword',
    name: '青瓷飞剑',
    title: '寻影穿云',
    shortRole: '[追踪] [穿透] 剑气',
    category: 'attack',
    cost: 4,
    cooldown: 1.05,
    basePower: 22,
    range: 410,
    description: '御出 [追踪] 青瓷 [剑气]，弧线锁敌并 [穿透] 墨妖。',
    tierNote: '[升阶] 齐射剑数增至 {1/2/3} 道，[穿透] 层数同步提升',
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
    shortRole: '环形 [朱砂星雨] 群伤',
    category: 'attack',
    cost: 4,
    cooldown: 1.35,
    basePower: 14,
    range: 340,
    description: '向四周喷涌环形 [朱砂星雨]，高效清扫成群墨点。',
    tierNote: '[升阶] 喷涌星瓣增至 {6/9/12} 枚，清群更猛',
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
    shortRole: '锁敌 [流星] [范围爆伤]',
    category: 'attack',
    cost: 5,
    cooldown: 1.7,
    basePower: 38,
    range: 430,
    description: '抛出锁敌 [流星]，坠落 [引爆] 大范围 [震荡] 伤害。',
    tierNote: '[升阶] 爆破半径扩大，[三阶] 每次 [齐射] {2} 颗流星',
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
    shortRole: '宽幅 [月刃] [穿透] 横扫',
    category: 'attack',
    cost: 5,
    cooldown: 1.45,
    basePower: 30,
    range: 360,
    description: '挥出宽幅炽焰 [月刃]，高 [穿透] 横扫路径上成排墨妖。',
    tierNote: '[升阶] 放宽 [月刃] 宽度，[三阶] 追加 [双月] 齐飞',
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
    shortRole: '群体 [玄冰] [减速]',
    category: 'control',
    cost: 4,
    cooldown: 2.1,
    basePower: 16,
    range: 195,
    description: '扩散六棱 [玄冰] 阵纹，冻伤周围墨妖并施加显著 [减速]。',
    tierNote: '[升阶] 扩大 [霜环] 半径，[减速] 力度提升至 {42%/54%/64%}',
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
    shortRole: '漩涡 [牵引] [减速]',
    category: 'control',
    cost: 5,
    cooldown: 2.0,
    basePower: 15,
    range: 220,
    description: '展开太阴漩涡 [牵引] 并 [减速] 妖潮，配 [太极阳核] 触发 [阴阳合璧]。',
    tierNote: '[升阶] 强化漩涡 [牵引] 与 [阴阳合璧] 爆发威力',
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
    shortRole: '金波 [击退] [易伤]',
    category: 'control',
    cost: 5,
    cooldown: 2.05,
    basePower: 20,
    range: 220,
    description: '迸发金波 [击退] 墨妖并施加 [易伤]，配 [太极阴核] 触发 [阴阳合璧]。',
    tierNote: '[升阶] [易伤] 倍率增至 {+28%/+42%/+58%}，[击退] 更强',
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
    shortRole: '[紫霄雷] 连锁弹射',
    category: 'control',
    cost: 5,
    cooldown: 1.5,
    basePower: 25,
    range: 370,
    description: '降下 [紫霄雷] 在多名墨妖间弹射；配 [玄冰光环] 触发 [冰雷交织]。',
    tierNote: '[升阶] 雷链弹射目标增至 {3/5/7} 名，单跳伤害大幅提高',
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
    shortRole: '左右 [邻位提速]',
    category: 'support',
    cost: 4,
    cooldown: 1.55,
    basePower: 14,
    range: 340,
    description: '为同环左右相邻器灵提供 [提速]，并 [齐射] 双羽灵矢。',
    tierNote: '[升阶] [邻位提速] 提升至 {+28%/+45%/+65%}',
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
    shortRole: '[旋转护盾] 挡怪加盾',
    category: 'support',
    cost: 4,
    cooldown: 2.6,
    basePower: 22,
    range: 140,
    description: '展开 [旋转护盾] 撞退墨妖，并周期补充 [阵眼护盾]。',
    tierNote: '[升阶] 加宽盾弧、强化反伤并大幅提升 [护盾] 回复',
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
    shortRole: '[阵眼] [回血] [净墨]',
    category: 'support',
    cost: 5,
    cooldown: 3.1,
    basePower: 16,
    range: 240,
    description: '周期为 [阵眼] [回血] 并荡出 [净墨] 涟漪击伤近身妖物。',
    tierNote: '[升阶] 单次 [回血] 增至 {3/6/11} 点并扩大净墨范围',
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
    shortRole: '放大十重 [共鸣] 伤害',
    category: 'support',
    cost: 6,
    cooldown: 1.85,
    basePower: 18,
    range: 360,
    description: '大幅增幅 [对角连携]、[三才三角] 与 [三环交汇] 等几何 [共鸣] 威力。',
    tierNote: '[升阶] 全场几何 [共鸣] 增幅提升至 {+30%/+55%/+85%}',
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
