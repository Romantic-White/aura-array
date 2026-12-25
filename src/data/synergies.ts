import { PALETTE } from './palette.ts';
import type { SynergyDef, SynergyKind } from '../types/game.ts';

export const SYNERGY_DEFS: Record<SynergyKind, SynergyDef> = {
  opposition: {
    kind: 'opposition',
    name: '对角连携',
    shortRule: '同环 180° 相对双位',
    description: '同环成对角落位时，两器灵之间织出几何光丝，切割一切穿行的墨妖。',
    color: PALETTE.cinnabar,
  },
  triad: {
    kind: 'triad',
    name: '三才三角',
    shortRule: '中环 120° 等边三位',
    description: '中环每隔一槽布满三枚器灵形成三才阵域，持续脉冲群伤并赐予阵眼护盾。',
    color: PALETTE.celadon,
  },
  taiji: {
    kind: 'taiji',
    name: '阴阳合璧',
    shortRule: '太极阴核 + 太极阳核',
    description: '阴阳双核同场激活阵眼旋转太极图，交替施放太阴聚涡与太阳震爆。',
    color: PALETTE.violet,
  },
  alignment: {
    kind: 'alignment',
    name: '三环交汇',
    shortRule: '内·中·外三环同径对齐',
    description: '运转中三环器灵汇于同径射线时，绽放鎏金光束并触发能量涌泉与流星齐射。',
    color: PALETTE.gold,
  },
};

export const SYNERGY_ORDER: SynergyKind[] = [
  'alignment',
  'opposition',
  'triad',
  'taiji',
];
