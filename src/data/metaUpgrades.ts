import { PALETTE } from './palette.ts';

export type MetaUpgradeId =
  | 'start_essence'
  | 'core_vitality'
  | 'spirit_temper'
  | 'celestial_tempo'
  | 'synergy_mastery'
  | 'thunder_attune'
  | 'fortune_shop'
  | 'opening_relic';

export interface MetaUpgradeDef {
  id: MetaUpgradeId;
  name: string;
  seal: string;
  category: '灵脉' | '阵法' | '天雷' | '机缘';
  maxLevel: number;
  costs: readonly number[];
  accent: string;
  summary: string;
  effectText: (level: number) => string;
}

export const META_UPGRADES: MetaUpgradeDef[] = [
  {
    id: 'start_essence',
    name: '初聚灵脉',
    seal: '脉',
    category: '灵脉',
    maxLevel: 5,
    costs: [10, 18, 28, 42, 60],
    accent: PALETTE.gold,
    summary: '每局开局额外获得 +4 灵石 / 级，更快成型高阶阵型。',
    effectText: (lv) => (lv === 0 ? '未修行' : `开局灵石 +${lv * 4}`),
  },
  {
    id: 'core_vitality',
    name: '固本阵眼',
    seal: '固',
    category: '灵脉',
    maxLevel: 5,
    costs: [10, 18, 28, 42, 60],
    accent: PALETTE.jade,
    summary: '阵眼最大灵力 +25、每波结算自动回复 +5 灵力 / 级。',
    effectText: (lv) => (lv === 0 ? '未修行' : `最大灵力 +${lv * 25} · 波次自愈 +${lv * 5}`),
  },
  {
    id: 'spirit_temper',
    name: '器灵淬锋',
    seal: '锋',
    category: '阵法',
    maxLevel: 5,
    costs: [12, 22, 34, 50, 72],
    accent: PALETTE.cinnabar,
    summary: '全场器灵基础伤害永久 +10% / 级，剑气与雷火更凌厉。',
    effectText: (lv) => (lv === 0 ? '未修行' : `全器灵伤害 +${lv * 10}%`),
  },
  {
    id: 'celestial_tempo',
    name: '周天流转',
    seal: '转',
    category: '阵法',
    maxLevel: 5,
    costs: [12, 22, 34, 50, 72],
    accent: PALETTE.celadon,
    summary: '全场器灵施法速度与三环运转速度 +8% / 级。',
    effectText: (lv) => (lv === 0 ? '未修行' : `施法与转速 +${lv * 8}%`),
  },
  {
    id: 'synergy_mastery',
    name: '共鸣通玄',
    seal: '鸣',
    category: '阵法',
    maxLevel: 5,
    costs: [14, 24, 38, 56, 80],
    accent: PALETTE.violet,
    summary: '十重几何共鸣伤害与阵眼护盾输出 +15% / 级。',
    effectText: (lv) => (lv === 0 ? '未修行' : `十重共鸣效能 +${lv * 15}%`),
  },
  {
    id: 'thunder_attune',
    name: '天雷蓄势',
    seal: '雷',
    category: '天雷',
    maxLevel: 5,
    costs: [10, 18, 30, 46, 65],
    accent: PALETTE.amber,
    summary: '主动技「阵眼天雷」冷却 -0.45s、雷爆半径 +14、伤害 +24% / 级。',
    effectText: (lv) =>
      lv === 0
        ? '未修行'
        : `冷却 -${(lv * 0.45).toFixed(2)}s · 范围 +${lv * 14} · 伤害 +${lv * 24}%`,
  },
  {
    id: 'fortune_shop',
    name: '福缘商坊',
    seal: '商',
    category: '机缘',
    maxLevel: 3,
    costs: [16, 32, 54],
    accent: PALETTE.frost,
    summary: '商坊直接刷出二阶器灵概率 +10% / 级，并降低换一批灵石消耗。',
    effectText: (lv) =>
      lv === 0 ? '未修行' : `二阶直出 +${lv * 10}% · 刷新减费 ${Math.min(1, lv)}`,
  },
  {
    id: 'opening_relic',
    name: '开局奇宝',
    seal: '宝',
    category: '机缘',
    maxLevel: 3,
    costs: [20, 40, 68],
    accent: PALETTE.cinnabar,
    summary: 'Lv1 开局赠阵道真言；Lv2 初始青瓷飞剑直升二阶；Lv3 额外再赠一枚奇遇真言！',
    effectText: (lv) =>
      lv === 0
        ? '未修行'
        : lv === 1
          ? '开局赠 1 枚阵道真言'
          : lv === 2
            ? '赠真言 + 初始飞剑升二阶'
            : '赠 2 枚真言 + 初始飞剑升二阶',
  },
];

export const META_UPGRADE_MAP: Record<MetaUpgradeId, MetaUpgradeDef> = META_UPGRADES.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<MetaUpgradeId, MetaUpgradeDef>
);

export function getMetaUpgradeCost(def: MetaUpgradeDef, currentLevel: number): number | null {
  if (currentLevel >= def.maxLevel) return null;
  return def.costs[currentLevel] ?? def.costs[def.costs.length - 1];
}
