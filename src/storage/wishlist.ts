import { GALLERY_PRESETS } from '../data/gallery.ts';
import { SPIRIT_MAP } from '../data/spirits.ts';
import type { SpiritId } from '../types/game.ts';

const WISHLIST_STORAGE_KEY = 'aura_array_wishlist_v1';
const FOLLOWED_PRESETS_STORAGE_KEY = 'aura_array_followed_presets_v1';

function isValidSpiritId(id: unknown): id is SpiritId {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(SPIRIT_MAP, id);
}

function isValidPresetId(id: unknown): id is string {
  return typeof id === 'string' && GALLERY_PRESETS.some((p) => p.id === id);
}

function getPresetSpiritIds(presetId: string): SpiritId[] {
  const preset = GALLERY_PRESETS.find((p) => p.id === presetId);
  if (!preset) return [];
  const seen = new Set<SpiritId>();
  const out: SpiritId[] = [];
  for (const pl of preset.placements) {
    if (!seen.has(pl.defId)) {
      seen.add(pl.defId);
      out.push(pl.defId);
    }
  }
  return out;
}

function normalizeWishlist(ids: readonly SpiritId[]): SpiritId[] {
  const seen = new Set<SpiritId>();
  const out: SpiritId[] = [];
  for (const id of ids) {
    if (isValidSpiritId(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function normalizeFollowedPresets(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (isValidPresetId(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export function loadWishlist(): SpiritId[] {
  try {
    const raw = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeWishlist(parsed.filter(isValidSpiritId));
  } catch {
    return [];
  }
}

export function saveWishlist(ids: readonly SpiritId[]): void {
  const clean = normalizeWishlist(ids);
  try {
    window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function toggleWishlistSpirit(id: SpiritId): SpiritId[] {
  const current = loadWishlist();
  const next = current.includes(id)
    ? current.filter((item) => item !== id)
    : [...current, id];
  saveWishlist(next);
  return next;
}

export function addWishlistSpirits(ids: readonly SpiritId[]): SpiritId[] {
  const current = loadWishlist();
  const next = normalizeWishlist([...current, ...ids]);
  saveWishlist(next);
  return next;
}

export function removeWishlistSpirits(ids: readonly SpiritId[]): SpiritId[] {
  const removeSet = new Set(ids);
  const next = loadWishlist().filter((item) => !removeSet.has(item));
  saveWishlist(next);
  return next;
}

export function loadFollowedPresets(): string[] {
  try {
    const raw = window.localStorage.getItem(FOLLOWED_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeFollowedPresets(parsed.filter(isValidPresetId));
  } catch {
    return [];
  }
}

export function saveFollowedPresets(ids: readonly string[]): void {
  const clean = normalizeFollowedPresets(ids);
  try {
    window.localStorage.setItem(FOLLOWED_PRESETS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearFollowedPresets(): void {
  saveFollowedPresets([]);
}

export function removeFollowedPreset(
  presetId: string
): { presets: string[]; wishlist: SpiritId[] } {
  const currentPresets = loadFollowedPresets();
  const nextPresets = currentPresets.filter((id) => id !== presetId);
  saveFollowedPresets(nextPresets);

  // Compute spirits still needed by remaining followed presets so we never strip shared spirits
  const protectedSpirits = new Set<SpiritId>();
  for (const pid of nextPresets) {
    for (const spId of getPresetSpiritIds(pid)) {
      protectedSpirits.add(spId);
    }
  }

  const removable = getPresetSpiritIds(presetId).filter((spId) => !protectedSpirits.has(spId));
  const nextWishlist = removeWishlistSpirits(removable);
  return { presets: nextPresets, wishlist: nextWishlist };
}

export function toggleFollowPreset(
  presetId: string
): { presets: string[]; wishlist: SpiritId[]; followed: boolean } {
  if (!isValidPresetId(presetId)) {
    return { presets: loadFollowedPresets(), wishlist: loadWishlist(), followed: false };
  }
  const currentPresets = loadFollowedPresets();
  if (currentPresets.includes(presetId)) {
    const res = removeFollowedPreset(presetId);
    return { ...res, followed: false };
  }

  const nextPresets = normalizeFollowedPresets([...currentPresets, presetId]);
  saveFollowedPresets(nextPresets);
  const nextWishlist = addWishlistSpirits(getPresetSpiritIds(presetId));
  return { presets: nextPresets, wishlist: nextWishlist, followed: true };
}

export function clearWishlist(): SpiritId[] {
  saveWishlist([]);
  clearFollowedPresets();
  return [];
}
