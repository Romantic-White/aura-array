import { PALETTE } from './palette.ts';
import type { SynergyDef, SynergyKind } from '../types/game.ts';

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
    shortRule: '中环 120° 等边三位',
    description: '中环隔位三枚器灵结出青碧三才阵域，持续群伤并赐予阵眼护盾。',
    color: PALETTE.celadon,
  },
  quadrant: {
    kind: 'quadrant',
    name: '四象方阵',
    shortRule: '内环满4位 或 外环90°四位',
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
    shortRule: '外环 8/8 全满',
    description: '点亮外缘八卦周天法轮，全场器灵施法速度 +30%、全伤害 +28%。',
    color: '#2d7a70',
  },
  alignment: {
    kind: 'alignment',
    name: '三环交汇',
    shortRule: '内·中·外三环同径对齐',
    description: '运转中三环器灵汇于同径射线，绽放贯穿鎏金光束并齐射流星涌泉。',
    color: PALETTE.gold,
  },
  taiji: {
    kind: 'taiji',
    name: '阴阳合璧',
    shortRule: '太极阴核 + 太极阳核',
    description: '阴阳双核同场激活阵眼大型旋转太极图，交替施放太阴牵引与太阳震爆。',
    color: PALETTE.violet,
  },
  sword_array: {
    kind: 'sword_array',
    name: '万剑归宗',
    shortRule: '≥3 攻伐器灵 或 ≥2 青瓷飞剑',
    description: '周期在阵眼外凝聚 6～10 柄青瓷剑影盘旋护阵，随即齐发寻敌穿刺！',
    color: PALETTE.jade,
  },
  frost_thunder: {
    kind: 'frost_thunder',
    name: '冰雷交织',
    shortRule: '玄冰光环 + 紫霄雷印',
    description: '紫霄天雷击中处于玄冰减速状态的墨妖时，引爆冰雷碎裂电弧连锁爆伤！',
    color: PALETTE.frost,
  },
  flame_guard: {
    kind: 'flame_guard',
    name: '流火护天',
    shortRule: '火系(涌泉/星轮) + 护体(玄盾/青莲)',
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
