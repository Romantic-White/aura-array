import { SPIRIT_MAP } from '../data/spirits.ts';
import type { SpiritId } from '../types/game.ts';

const WISHLIST_STORAGE_KEY = 'aura_array_wishlist_v1';

function isValidSpiritId(id: unknown): id is SpiritId {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(SPIRIT_MAP, id);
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

export function clearWishlist(): SpiritId[] {
  saveWishlist([]);
  return [];
}
