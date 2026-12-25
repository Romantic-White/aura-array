import { PALETTE } from './palette.ts';
import type { SpiritDef, SpiritId, SpiritTier } from '../types/game.ts';

/**
 * 20 枚器灵总表：
 * - 费用梯度：3费×3 / 4费×6 / 5费×8 / 6费×3
 * - 四大职能均衡：攻伐×5 / 控场×5 / 护体×5 / 灵枢×5
 * - 六大流派分布：剑宗×3 / 流火×4 / 玄冰×3 / 紫雷×3 / 太极×4 / 青木×3
 */
export const SPIRIT_DEFS: SpiritDef[] = [
  // ==================== 攻伐 (5) ====================
  {
    id: 'return_talisman',
    name: '回旋剑符',
    title: '折锋扫墨',
    shortRole: '[回旋] 分裂 [穿透] 剑符',
    category: 'attack',
    school: 'sword',
    role: 'offense',
    cost: 3,
    cooldown: 1.35,
    basePower: 18,
    range: 340,
    description: '掷出 [穿透] 剑符，至最远点分裂为返程小符飞回当前旋转槽位，随环横扫大扇区。',
    tierNote: '[升阶] 折返分裂增至 {2/4/6} 枚，[三阶] 齐掷双旋金符',
    visual: {
      primary: '#2c8a7b',
      secondary: PALETTE.gold,
      petals: 4,
      motif: 'return_talisman',
    },
  },
  {
    id: 'celadon_sword',
    name: '青瓷飞剑',
    title: '寻影穿云',
    shortRole: '[追踪] [穿透] 剑气',
    category: 'attack',
    school: 'sword',
    role: 'offense',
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
    school: 'flame',
    role: 'offense',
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
    school: 'flame',
    role: 'offense',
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
    school: 'flame',
    role: 'offense',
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

  // ==================== 控场 (5) ====================
  {
    id: 'ink_lotus',
    name: '墨毒幽莲',
    title: '蚀骨传染',
    shortRole: '[墨毒] [蚀甲] 阵亡传染',
    category: 'control',
    school: 'wood',
    role: 'control',
    cost: 3,
    cooldown: 1.4,
    basePower: 13,
    range: 360,
    description: '抛洒 [追踪] 毒瓣叠加 [墨毒] 与 [蚀甲]，宿主阵亡时莲爆传染全层毒素。',
    tierNote: '[升阶] 齐抛毒瓣增至 {2/3/4} 枚，[三阶] 阵亡触发二次连锁盛放',
    visual: {
      primary: '#2f7a5c',
      secondary: '#6b4c8e',
      petals: 6,
      motif: 'ink_lotus',
    },
  },
  {
    id: 'frost_halo',
    name: '玄冰光环',
    title: '六棱凝霜',
    shortRole: '群体 [玄冰] [减速]',
    category: 'control',
    school: 'frost',
    role: 'control',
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
    school: 'taiji',
    role: 'control',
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
    school: 'taiji',
    role: 'control',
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
    school: 'thunder',
    role: 'control',
    cost: 5,
    cooldown: 1.5,
    basePower: 25,
    range: 370,
    description: '降下 [紫霄雷] 在多名墨妖间弹射；配 [玄冰] 触发 [冰雷碎爆]。',
    tierNote: '[升阶] 雷链弹射目标增至 {3/5/7} 名，单跳伤害大幅提高',
    visual: {
      primary: PALETTE.violet,
      secondary: '#a884d4',
      petals: 8,
      motif: 'violet_thunder',
    },
  },

  // ==================== 护体 (5) ====================
  {
    id: 'bamboo_ward',
    name: '翠竹灵障',
    title: '清节挡煞',
    shortRole: '[竹篱] 弹反 [护盾] [回血]',
    category: 'support',
    school: 'wood',
    role: 'guard',
    cost: 3,
    cooldown: 2.7,
    basePower: 16,
    range: 160,
    description: '在环弧升起物理 [竹篱] 滞留并弹反冲锋墨箭，周期凝露提供 [护盾] 与 [回血]。',
    tierNote: '[升阶] 延展至 {2/3/4} 节玉竹屏风，[三阶] 附带荆棘反伤',
    visual: {
      primary: '#3f8c66',
      secondary: '#9ad0a4',
      petals: 3,
      motif: 'bamboo_ward',
    },
  },
  {
    id: 'aegis_seal',
    name: '玄盾法印',
    title: '弧盾御敌',
    shortRole: '[旋转护盾] 挡怪加盾',
    category: 'support',
    school: 'frost',
    role: 'guard',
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
    id: 'thunder_pillar',
    name: '伏雷镇杵',
    title: '雷铠反掣',
    shortRole: '[雷铠] [护盾] 受击反劈',
    category: 'support',
    school: 'thunder',
    role: 'guard',
    cost: 4,
    cooldown: 2.4,
    basePower: 24,
    range: 250,
    description: '周期赐予 [雷铠] [护盾]，[阵眼] 受击或近敌闯入警戒圈时反劈连锁 [紫霄雷] 与麻痹。',
    tierNote: '[升阶] 反劈雷链增至 {3/5/7} 跳，[三阶] 附带近身震退',
    visual: {
      primary: '#6d4fa1',
      secondary: PALETTE.gold,
      petals: 4,
      motif: 'thunder_pillar',
    },
  },
  {
    id: 'lotus_plate',
    name: '青莲阵盘',
    title: '润脉净墨',
    shortRole: '[阵眼] [回血] [净墨]',
    category: 'support',
    school: 'wood',
    role: 'guard',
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
    id: 'flame_phoenix',
    name: '离火玄凰',
    title: '涅槃巡焰',
    shortRole: '[火凰] 逆巡火墙 浴火清场',
    category: 'support',
    school: 'flame',
    role: 'guard',
    cost: 6,
    cooldown: 2.5,
    basePower: 32,
    range: 260,
    description: '召唤 [火凰] 逆向绕环拉出 [灼墨] 火墙，掠过友灵缩减冷却；低血触发浴火涅槃清场。',
    tierNote: '[升阶] 火墙加宽且增盾，[三阶] 化作双凰对角同舞引爆涅槃',
    visual: {
      primary: '#d4482f',
      secondary: '#f2b84b',
      petals: 5,
      motif: 'flame_phoenix',
    },
  },

  // ==================== 灵枢 (5) ====================
  {
    id: 'star_wing',
    name: '星轨光翼',
    title: '邻位迅流',
    shortRole: '左右 [邻位提速]',
    category: 'support',
    school: 'sword',
    role: 'pivot',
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
    id: 'frost_prism',
    name: '寒晶折镜',
    title: '分光裂束',
    shortRole: '冰镜 [折射] 弹道 {1} 分 {2~3}',
    category: 'support',
    school: 'frost',
    role: 'pivot',
    cost: 5,
    cooldown: 2.2,
    basePower: 18,
    range: 260,
    description: '外侧展开六棱冰镜，任何穿镜友方弹道当场 [折射] 分束并附加 [玄冰] [减速]。',
    tierNote: '[升阶] 镜幅放宽且增伤，[三阶] 化作双面八棱镜幕 {1} 分 {3} 束',
    visual: {
      primary: '#3f7fb5',
      secondary: '#a8d6f0',
      petals: 6,
      motif: 'frost_prism',
    },
  },
  {
    id: 'spirit_bell',
    name: '紫冥灵钟',
    title: '听雷震魂',
    shortRole: '[鸣钟] 蓄录雷/共鸣伤二段爆',
    category: 'support',
    school: 'thunder',
    role: 'pivot',
    cost: 5,
    cooldown: 2.9,
    basePower: 22,
    range: 270,
    description: '展开听雷域蓄录域内承受的雷伤与 [共鸣] 伤，周期 [鸣钟] 释放全范围二段音波震爆。',
    tierNote: '[升阶] 蓄能转化增至 {35%/50%/68%}，[三阶] 触发三叠震魂连响',
    visual: {
      primary: '#8258b2',
      secondary: PALETTE.gold,
      petals: 4,
      motif: 'spirit_bell',
    },
  },
  {
    id: 'tri_instrument',
    name: '聚灵三仪',
    title: '共鸣倍增',
    shortRole: '放大全阵 [共鸣] 伤害',
    category: 'support',
    school: 'taiji',
    role: 'pivot',
    cost: 6,
    cooldown: 1.85,
    basePower: 18,
    range: 360,
    description: '大幅增幅 [对角连携]、[三才六合] 与 [多环交汇] 等几何 [共鸣] 威力。',
    tierNote: '[升阶] 全场几何 [共鸣] 增幅提升至 {+30%/+55%/+85%}',
    visual: {
      primary: PALETTE.gold,
      secondary: PALETTE.violet,
      petals: 3,
      motif: 'tri_instrument',
    },
  },
  {
    id: 'mirror_phantom',
    name: '虚镜幻灵',
    title: '照影双施',
    shortRole: '[镜像] 复制同环 {180°} 对角技能',
    category: 'support',
    school: 'taiji',
    role: 'pivot',
    cost: 6,
    cooldown: 1.75,
    basePower: 20,
    range: 360,
    description: '自动 [镜像] 复制同环 {180°} 对角器灵技能独立施法，天然成 [对角连携]（不递归）。',
    tierNote: '[升阶] 复制威力增至 {75%/100%/120%}，[三阶] 兼映右侧友灵双影施法',
    visual: {
      primary: '#536d8a',
      secondary: '#d9b568',
      petals: 8,
      motif: 'mirror_phantom',
    },
  },
];

export const SPIRIT_MAP: Record<SpiritId, SpiritDef> = Object.fromEntries(
  SPIRIT_DEFS.map((def) => [def.id, def])
) as Record<SpiritId, SpiritDef>;

/**
 * 套装计件权重（用户拍板公式）：
 * Ⅰ阶 = 1 件，Ⅱ阶 = 1 件，Ⅲ阶 = 2 件（未来 4 阶 = 2 件，5 阶 = 3 件）。
 */
export function getSpiritSetWeight(tier: SpiritTier): number {
  return 1 + Math.floor((tier - 1) / 2);
}

export function getTierPowerScale(tier: SpiritTier): number {
  if (tier === 2) return 1.85;
  if (tier === 3) return 3.35;
  return 1;
}

export function getTierCooldownScale(tier: SpiritTier): number {
  if (tier === 2) return 0.88;
  if (tier === 3) return 0.74;
  return 1;
}

export function getStarWingHaste(tier: SpiritTier): number {
  if (tier === 2) return 0.45;
  if (tier === 3) return 0.65;
  return 0.28;
}

export function getTriInstrumentAmp(tier: SpiritTier): number {
  if (tier === 2) return 0.55;
  if (tier === 3) return 0.85;
  return 0.3;
}
