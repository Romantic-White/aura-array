import type {
  PassiveId,
  RingDirection,
  RingIndex,
  SpiritId,
  SpiritTier,
} from '../types/game.ts';

const LEADERBOARD_STORAGE_KEY = 'aura_array_leaderboard_v1';
const MAX_LEADERBOARD_ENTRIES = 50;

export interface SnapshotRingState {
  index: RingIndex;
  dir: RingDirection;
  slots: Array<{ defId: SpiritId; tier: SpiritTier } | null>;
}

export interface LeaderboardRunEntry {
  id: string;
  timestamp: number;
  wave: number;
  durationSec: number;
  totalKills: number;
  peakSynergies: number;
  daoEarned: number;
  activeGeoNames: string[];
  activeTraitNames: string[];
  passives: Array<{ id: PassiveId; name: string; stacks: number }>;
  rings: [SnapshotRingState, SnapshotRingState, SnapshotRingState];
  victory: boolean;
}

export type LeaderboardSortKey = 'wave' | 'kills' | 'duration' | 'date';

function compareRankOrder(a: LeaderboardRunEntry, b: LeaderboardRunEntry): number {
  if (b.wave !== a.wave) return b.wave - a.wave;
  if (b.totalKills !== a.totalKills) return b.totalKills - a.totalKills;
  if (a.durationSec !== b.durationSec) return a.durationSec - b.durationSec;
  return b.timestamp - a.timestamp;
}

function isValidEntry(raw: unknown): raw is LeaderboardRunEntry {
  if (!raw || typeof raw !== 'object') return false;
  const e = raw as Partial<LeaderboardRunEntry>;
  return (
    typeof e.id === 'string' &&
    typeof e.timestamp === 'number' &&
    typeof e.wave === 'number' &&
    typeof e.durationSec === 'number' &&
    typeof e.totalKills === 'number' &&
    Array.isArray(e.rings) &&
    e.rings.length === 3
  );
}

function saveLeaderboard(entries: readonly LeaderboardRunEntry[]): void {
  try {
    window.localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadLeaderboard(): LeaderboardRunEntry[] {
  try {
    const raw = window.localStorage.getItem(LEADERBOARD_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidEntry)
      .sort(compareRankOrder)
      .slice(0, MAX_LEADERBOARD_ENTRIES);
  } catch {
    return [];
  }
}

export function recordLeaderboardRun(
  entry: Omit<LeaderboardRunEntry, 'id' | 'timestamp'>
): LeaderboardRunEntry[] {
  const existing = loadLeaderboard();
  const now = Date.now();
  const roundedDuration = Math.max(0, Math.round(entry.durationSec));

  // Deduplicate rapid duplicate writes for the exact same run
  const duplicate = existing.some(
    (item) =>
      Math.abs(now - item.timestamp) < 5000 &&
      item.wave === entry.wave &&
      item.totalKills === entry.totalKills &&
      item.durationSec === roundedDuration &&
      item.daoEarned === entry.daoEarned
  );
  if (duplicate) {
    return existing;
  }

  const created: LeaderboardRunEntry = {
    ...entry,
    durationSec: roundedDuration,
    id: `run_${now}_${Math.floor(Math.random() * 10000)}`,
    timestamp: now,
  };

  const merged = [...existing, created]
    .sort(compareRankOrder)
    .slice(0, MAX_LEADERBOARD_ENTRIES);

  saveLeaderboard(merged);
  return merged;
}

export function sortLeaderboard(
  entries: readonly LeaderboardRunEntry[],
  sortBy: LeaderboardSortKey
): LeaderboardRunEntry[] {
  const copy = [...entries];
  switch (sortBy) {
    case 'wave':
      return copy.sort(compareRankOrder);
    case 'kills':
      return copy.sort((a, b) => {
        if (b.totalKills !== a.totalKills) return b.totalKills - a.totalKills;
        if (b.wave !== a.wave) return b.wave - a.wave;
        return a.durationSec - b.durationSec;
      });
    case 'duration':
      return copy.sort((a, b) => {
        if (b.durationSec !== a.durationSec) return b.durationSec - a.durationSec;
        if (b.wave !== a.wave) return b.wave - a.wave;
        return b.totalKills - a.totalKills;
      });
    case 'date':
      return copy.sort((a, b) => b.timestamp - a.timestamp);
  }
}
