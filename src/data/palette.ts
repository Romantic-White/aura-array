import type { RingConfig } from '../types/game.ts';

export const APP_VERSION = '0.1.1';
export const APP_TITLE = '器灵布阵';
export const APP_SUBTITLE = 'Aura Array';

export const PALETTE = {
  paperLight: '#f5efe4',
  paperMid: '#eee5d5',
  paperDeep: '#e2d5be',
  ink: '#272523',
  inkSoft: '#5a534a',
  inkFaint: 'rgba(39, 37, 35, 0.14)',
  inkLine: 'rgba(39, 37, 35, 0.24)',
  celadon: '#3c9487',
  cinnabar: '#c94a38',
  frost: '#4677a8',
  gold: '#c59032',
  violet: '#7a57a3',
  amber: '#d47a2e',
  jade: '#4fa38e',
  paperWhite: '#fbf7ef',
} as const;

export const WORLD_RADIUS = 390;
export const CORE_RADIUS = 38;
export const BENCH_SIZE = 8;
export const MAX_STANDARD_WAVE = 15;

export const RING_CONFIGS: [RingConfig, RingConfig, RingConfig] = [
  {
    index: 0,
    name: '内环',
    slotCount: 4,
    radiusRatio: 0.27,
    baseSpeed: 0.56,
    defaultDir: 1,
  },
  {
    index: 1,
    name: '中环',
    slotCount: 6,
    radiusRatio: 0.49,
    baseSpeed: 0.34,
    defaultDir: -1,
  },
  {
    index: 2,
    name: '外环',
    slotCount: 8,
    radiusRatio: 0.72,
    baseSpeed: 0.2,
    defaultDir: 1,
  },
];

export const CATEGORY_LABELS = {
  attack: { name: '攻伐', color: PALETTE.cinnabar },
  control: { name: '控场', color: PALETTE.frost },
  support: { name: '护体增幅', color: PALETTE.celadon },
} as const;

export const TIER_NAMES: Record<1 | 2 | 3, string> = {
  1: '一阶 · 初灵',
  2: '二阶 · 灵华',
  3: '三阶 · 仙器',
};

export const TIER_NUMERALS: Record<1 | 2 | 3, string> = {
  1: 'Ⅰ',
  2: 'Ⅱ',
  3: 'Ⅲ',
};
