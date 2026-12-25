import {
  META_UPGRADES,
  META_UPGRADE_MAP,
  getMetaUpgradeCost,
  type MetaUpgradeId,
} from '../data/metaUpgrades.ts';

const META_STORAGE_KEY = 'aura_array_meta_v1';
const STARTER_DAO_ESSENCE = 15;

export interface MetaProfile {
  daoEssence: number;
  totalEarnedDao: number;
  highestWave: number;
  totalRuns: number;
  totalVictories: number;
  upgrades: Record<MetaUpgradeId, number>;
}

export interface ComputedMetaBonuses {
  startEssenceBonus: number;
  coreMaxHpBonus: number;
  waveEndHeal: number;
  spiritDamageMult: number;
  spiritHasteBonus: number;
  ringSpeedMult: number;
  synergyPowerMult: number;
  thunderCooldown: number;
  thunderRadius: number;
  thunderDamageMult: number;
  shopTier2Chance: number;
  shopRerollDiscount: number;
  shopSlotsBonus: number;
  openingRelicLevel: number;
}

export interface RunRewardInput {
  waveReached: number;
  wavesCleared: number;
  totalKills: number;
  elitesSlain: number;
  peakSynergies: number;
  victory: boolean;
}

function createEmptyUpgrades(): Record<MetaUpgradeId, number> {
  return {
    start_essence: 0,
    core_vitality: 0,
    spirit_temper: 0,
    celestial_tempo: 0,
    synergy_mastery: 0,
    thunder_attune: 0,
    fortune_shop: 0,
    shop_slots: 0,
    opening_relic: 0,
  };
}

export function createDefaultMetaProfile(): MetaProfile {
  return {
    daoEssence: STARTER_DAO_ESSENCE,
    totalEarnedDao: STARTER_DAO_ESSENCE,
    highestWave: 0,
    totalRuns: 0,
    totalVictories: 0,
    upgrades: createEmptyUpgrades(),
  };
}

export function loadMetaProfile(): MetaProfile {
  const base = createDefaultMetaProfile();
  try {
    const raw = window.localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<MetaProfile>;
    const upgrades = createEmptyUpgrades();
    if (parsed.upgrades && typeof parsed.upgrades === 'object') {
      for (const def of META_UPGRADES) {
        const v = Number((parsed.upgrades as Record<string, unknown>)[def.id] ?? 0);
        upgrades[def.id] = Number.isFinite(v)
          ? Math.max(0, Math.min(def.maxLevel, Math.floor(v)))
          : 0;
      }
    }
    return {
      daoEssence: Math.max(0, Math.floor(Number(parsed.daoEssence ?? base.daoEssence))),
      totalEarnedDao: Math.max(0, Math.floor(Number(parsed.totalEarnedDao ?? base.totalEarnedDao))),
      highestWave: Math.max(0, Math.floor(Number(parsed.highestWave ?? 0))),
      totalRuns: Math.max(0, Math.floor(Number(parsed.totalRuns ?? 0))),
      totalVictories: Math.max(0, Math.floor(Number(parsed.totalVictories ?? 0))),
      upgrades,
    };
  } catch {
    return base;
  }
}

export function saveMetaProfile(profile: MetaProfile): void {
  try {
    window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota/restriction errors
  }
}

export function computeMetaBonuses(profile: MetaProfile): ComputedMetaBonuses {
  const u = profile.upgrades;
  const thunderLv = u.thunder_attune ?? 0;
  const tempoLv = u.celestial_tempo ?? 0;
  const shopLv = u.fortune_shop ?? 0;
  return {
    startEssenceBonus: (u.start_essence ?? 0) * 4,
    coreMaxHpBonus: (u.core_vitality ?? 0) * 25,
    waveEndHeal: (u.core_vitality ?? 0) * 5,
    spiritDamageMult: 1 + (u.spirit_temper ?? 0) * 0.1,
    spiritHasteBonus: tempoLv * 0.08,
    ringSpeedMult: 1 + tempoLv * 0.08,
    synergyPowerMult: 1 + (u.synergy_mastery ?? 0) * 0.15,
    thunderCooldown: Math.max(1.7, 4.0 - thunderLv * 0.45),
    thunderRadius: 96 + thunderLv * 14,
    thunderDamageMult: 1 + thunderLv * 0.24,
    shopTier2Chance: shopLv * 0.1,
    shopRerollDiscount: shopLv >= 1 ? 1 : 0,
    shopSlotsBonus: Math.max(0, Math.min(3, u.shop_slots ?? 0)),
    openingRelicLevel: u.opening_relic ?? 0,
  };
}

export function canAffordAnyMetaUpgrade(profile: MetaProfile): boolean {
  for (const def of META_UPGRADES) {
    const lv = profile.upgrades[def.id] ?? 0;
    const cost = getMetaUpgradeCost(def, lv);
    if (cost !== null && profile.daoEssence >= cost) {
      return true;
    }
  }
  return false;
}

export function purchaseMetaUpgrade(profile: MetaProfile, id: MetaUpgradeId): boolean {
  const def = META_UPGRADE_MAP[id];
  if (!def) return false;
  const lv = profile.upgrades[id] ?? 0;
  const cost = getMetaUpgradeCost(def, lv);
  if (cost === null || profile.daoEssence < cost) return false;

  profile.daoEssence -= cost;
  profile.upgrades[id] = lv + 1;
  saveMetaProfile(profile);
  return true;
}

export function calculateRunDaoReward(input: RunRewardInput): number {
  const baseParticipation = 12;
  const waveScore = input.wavesCleared * 7 + Math.max(0, input.waveReached - 1) * 2;
  const killScore = Math.floor(input.totalKills * 0.45) + input.elitesSlain * 4;
  const synergyScore = input.peakSynergies * 4;
  const victoryBonus = input.victory ? 45 : 0;
  return Math.max(14, baseParticipation + waveScore + killScore + synergyScore + victoryBonus);
}

export function countTotalUpgradeLevels(profile: MetaProfile): { current: number; max: number } {
  let current = 0;
  let max = 0;
  for (const def of META_UPGRADES) {
    current += profile.upgrades[def.id] ?? 0;
    max += def.maxLevel;
  }
  return { current, max };
}
