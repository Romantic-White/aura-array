import { PALETTE } from './palette.ts';

export type MetaUpgradeId =
  | 'start_essence'
  | 'core_vitality'
  | 'spirit_temper'
  | 'celestial_tempo'
  | 'synergy_mastery'
  | 'thunder_attune'
  | 'fortune_shop'
  | 'shop_slots'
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
    summary: '每局开局额外获得 {+4} [灵石] / 级，更快成型高阶阵型。',
    effectText: (lv) => (lv === 0 ? '未修行' : `开局 [灵石] {+${lv * 4}}`),
  },
  {
    id: 'core_vitality',
    name: '固本阵眼',
    seal: '固',
    category: '灵脉',
    maxLevel: 5,
    costs: [10, 18, 28, 42, 60],
    accent: PALETTE.jade,
    summary: '[阵眼] 血量上限 {+25}，每波结算自动 [回血] {+5} / 级。',
    effectText: (lv) => (lv === 0 ? '未修行' : `上限 {+${lv * 25}} · 波次 [回血] {+${lv * 5}}`),
  },
  {
    id: 'spirit_temper',
    name: '器灵淬锋',
    seal: '锋',
    category: '阵法',
    maxLevel: 5,
    costs: [12, 22, 34, 50, 72],
    accent: PALETTE.cinnabar,
    summary: '全场器灵基础伤害永久 {+10%} / 级，[剑气] 与雷火更猛。',
    effectText: (lv) => (lv === 0 ? '未修行' : `全器灵伤害 {+${lv * 10}%}`),
  },
  {
    id: 'celestial_tempo',
    name: '周天流转',
    seal: '转',
    category: '阵法',
    maxLevel: 5,
    costs: [12, 22, 34, 50, 72],
    accent: PALETTE.celadon,
    summary: '全场器灵 [提速] 且三环转速永久 {+8%} / 级。',
    effectText: (lv) => (lv === 0 ? '未修行' : `[提速] 与转速 {+${lv * 8}%}`),
  },
  {
    id: 'synergy_mastery',
    name: '共鸣通玄',
    seal: '鸣',
    category: '阵法',
    maxLevel: 5,
    costs: [14, 24, 38, 56, 80],
    accent: PALETTE.violet,
    summary: '十重几何 [共鸣] 伤害与 [护盾] 效能 {+15%} / 级。',
    effectText: (lv) => (lv === 0 ? '未修行' : `十重 [共鸣] 效能 {+${lv * 15}%}`),
  },
  {
    id: 'thunder_attune',
    name: '天雷蓄势',
    seal: '雷',
    category: '天雷',
    maxLevel: 5,
    costs: [10, 18, 30, 46, 65],
    accent: PALETTE.amber,
    summary: '[阵眼天雷] 冷却 {-0.45s}、雷爆半径 {+14}、伤害 {+24%} / 级。',
    effectText: (lv) =>
      lv === 0
        ? '未修行'
        : `冷却 {-${(lv * 0.45).toFixed(2)}s} · 范围 {+${lv * 14}} · 伤害 {+${lv * 24}%}`,
  },
  {
    id: 'fortune_shop',
    name: '福缘商坊',
    seal: '商',
    category: '机缘',
    maxLevel: 3,
    costs: [16, 32, 54],
    accent: PALETTE.frost,
    summary: '商坊直出 [二阶] 器灵概率 {+10%} / 级，换一批费用 {-1}。',
    effectText: (lv) =>
      lv === 0 ? '未修行' : `[二阶] 直出 {+${lv * 10}%} · 刷新减费 {${Math.min(1, lv)}}`,
  },
  {
    id: 'shop_slots',
    name: '广纳商坊',
    seal: '扩',
    category: '机缘',
    maxLevel: 3,
    costs: [18, 36, 62],
    accent: PALETTE.gold,
    summary: '每级商坊招募槽位 {+1}（最高 {6} 格），更快凑齐心仪仙阵。',
    effectText: (lv) =>
      lv === 0 ? '未修行' : `招募槽位 {+${lv}}（开局 {${Math.min(6, 3 + lv)}} 格）`,
  },
  {
    id: 'opening_relic',
    name: '开局奇宝',
    seal: '宝',
    category: '机缘',
    maxLevel: 3,
    costs: [20, 40, 68],
    accent: PALETTE.cinnabar,
    summary: '{Lv1} 赠 [阵道真言]；{Lv2} 初始 [飞剑] 直升 [二阶]；{Lv3} 再赠 {1} 枚！',
    effectText: (lv) =>
      lv === 0
        ? '未修行'
        : lv === 1
          ? '开局赠 {1} 枚 [阵道真言]'
          : lv === 2
            ? '赠真言 + 初始 [飞剑] 升 [二阶]'
            : '赠 {2} 枚真言 + 初始 [飞剑] 升 [二阶]',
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
