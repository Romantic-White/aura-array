import { GALLERY_PRESETS } from '../data/gallery.ts';
import { META_UPGRADES } from '../data/metaUpgrades.ts';
import { SPIRIT_MAP } from '../data/spirits.ts';
import type { SpiritId } from '../types/game.ts';
import {
  loadLeaderboard,
  type LeaderboardRunEntry,
} from './leaderboard.ts';
import {
  countTotalUpgradeLevels,
  createDefaultMetaProfile,
  loadMetaProfile,
  saveMetaProfile,
  type MetaProfile,
} from './meta.ts';
import {
  loadFollowedPresets,
  loadWishlist,
  saveFollowedPresets,
  saveWishlist,
} from './wishlist.ts';

export const SAVE_APP_ID = 'aura-array' as const;
export const SAVE_SCHEMA_VERSION = 1 as const;
export const SAVE_CODE_PREFIX = 'AURA1:';

export const STORAGE_KEYS = {
  meta: 'aura_array_meta_v1',
  leaderboard: 'aura_array_leaderboard_v1',
  wishlist: 'aura_array_wishlist_v1',
  followedPresets: 'aura_array_followed_presets_v1',
  tutorialDone: 'aura_array_tutorial_done_v1',
} as const;

export interface SaveDataPayload {
  meta: MetaProfile;
  leaderboard: LeaderboardRunEntry[];
  wishlist: SpiritId[];
  followedPresets: string[];
  tutorialDone: boolean;
}

export interface SaveSummary {
  daoEssence: number;
  highestWave: number;
  totalRuns: number;
  upgradeLevels: number;
  upgradeMax: number;
  leaderboardCount: number;
  wishlistCount: number;
  tutorialDone: boolean;
}

export interface SaveEnvelope {
  app: typeof SAVE_APP_ID;
  schemaVersion: typeof SAVE_SCHEMA_VERSION;
  exportedAt: string;
  checksum: string;
  summary: SaveSummary;
  data: SaveDataPayload;
}

export type SaveParseErrorCode =
  | 'empty'
  | 'format'
  | 'wrong_app'
  | 'unsupported_version'
  | 'checksum_mismatch'
  | 'corrupt_data';

export type SaveParseResult =
  | { ok: true; envelope: SaveEnvelope; sourceKind: 'code' | 'json' }
  | { ok: false; code: SaveParseErrorCode; message: string };

/**
 * Deterministic canonical JSON serializer (sorts object keys recursively)
 * so formatting differences never break checksum stability while any value tamper is caught.
 */
function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      const v = obj[key];
      if (v !== undefined) {
        sorted[key] = canonicalize(v);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalStringify(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

/**
 * Deterministic 32-bit FNV-1a checksum returned as 8-character lowercase hex.
 */
export function computeFnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const clean = b64url.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9\-_]+={0,2}$/.test(clean)) {
    throw new Error('Invalid Base64URL characters');
  }
  let base64 = clean.replace(/-/g, '+').replace(/_/g, '/');
  const pad = base64.length % 4;
  if (pad === 1) {
    throw new Error('Invalid Base64URL length');
  }
  if (pad > 0) {
    base64 += '='.repeat(4 - pad);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function readTutorialDoneFlag(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.tutorialDone) === '1';
  } catch {
    return false;
  }
}

function computeSummary(data: SaveDataPayload): SaveSummary {
  const lv = countTotalUpgradeLevels(data.meta);
  return {
    daoEssence: data.meta.daoEssence,
    highestWave: data.meta.highestWave,
    totalRuns: data.meta.totalRuns,
    upgradeLevels: lv.current,
    upgradeMax: lv.max,
    leaderboardCount: data.leaderboard.length,
    wishlistCount: data.wishlist.length,
    tutorialDone: data.tutorialDone,
  };
}

export function readCurrentSavePayload(): SaveDataPayload {
  return {
    meta: loadMetaProfile(),
    leaderboard: loadLeaderboard(),
    wishlist: loadWishlist(),
    followedPresets: loadFollowedPresets(),
    tutorialDone: readTutorialDoneFlag(),
  };
}

export function readCurrentSaveSummary(): SaveSummary {
  return computeSummary(readCurrentSavePayload());
}

export function buildSaveEnvelope(): SaveEnvelope {
  const data = readCurrentSavePayload();
  const checksum = computeFnv1aHex(canonicalStringify(data));
  return {
    app: SAVE_APP_ID,
    schemaVersion: SAVE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    checksum,
    summary: computeSummary(data),
    data,
  };
}

export function encodeSaveCode(envelope: SaveEnvelope): string {
  const json = JSON.stringify(envelope);
  const bytes = new TextEncoder().encode(json);
  return `${SAVE_CODE_PREFIX}${bytesToBase64Url(bytes)}`;
}

export function exportCurrentSaveCode(): { code: string; envelope: SaveEnvelope } {
  const envelope = buildSaveEnvelope();
  return { code: encodeSaveCode(envelope), envelope };
}

export function formatSaveFilename(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `aura-array-save-${y}${m}${d}-${hh}${mm}.json`;
}

export function downloadSaveJsonFile(envelope?: SaveEnvelope): { filename: string; envelope: SaveEnvelope } {
  const env = envelope ?? buildSaveEnvelope();
  const filename = formatSaveFilename();
  const blob = new Blob([JSON.stringify(env, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { filename, envelope: env };
}

function sanitizeMeta(raw: unknown): MetaProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Partial<MetaProfile>;
  const base = createDefaultMetaProfile();
  const upgrades = { ...base.upgrades };

  if (src.upgrades && typeof src.upgrades === 'object') {
    const rawUp = src.upgrades as Record<string, unknown>;
    for (const def of META_UPGRADES) {
      const val = Number(rawUp[def.id] ?? 0);
      upgrades[def.id] = Number.isFinite(val)
        ? Math.max(0, Math.min(def.maxLevel, Math.floor(val)))
        : 0;
    }
  }

  const numOrZero = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  };

  return {
    daoEssence: numOrZero(src.daoEssence),
    totalEarnedDao: numOrZero(src.totalEarnedDao),
    highestWave: numOrZero(src.highestWave),
    totalRuns: numOrZero(src.totalRuns),
    totalVictories: numOrZero(src.totalVictories),
    upgrades,
  };
}

function sanitizeLeaderboard(raw: unknown): LeaderboardRunEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const valid: LeaderboardRunEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Partial<LeaderboardRunEntry>;
    if (
      typeof e.id !== 'string' ||
      typeof e.timestamp !== 'number' ||
      typeof e.wave !== 'number' ||
      typeof e.durationSec !== 'number' ||
      typeof e.totalKills !== 'number' ||
      !Array.isArray(e.rings) ||
      e.rings.length !== 3
    ) {
      continue;
    }
    valid.push({
      id: e.id,
      timestamp: e.timestamp,
      wave: Math.max(1, Math.floor(e.wave)),
      durationSec: Math.max(0, Math.round(e.durationSec)),
      totalKills: Math.max(0, Math.floor(e.totalKills)),
      peakSynergies: Math.max(0, Math.floor(Number(e.peakSynergies ?? 0))),
      daoEarned: Math.max(0, Math.floor(Number(e.daoEarned ?? 0))),
      activeGeoNames: Array.isArray(e.activeGeoNames)
        ? e.activeGeoNames.filter((s): s is string => typeof s === 'string')
        : [],
      activeTraitNames: Array.isArray(e.activeTraitNames)
        ? e.activeTraitNames.filter((s): s is string => typeof s === 'string')
        : [],
      passives: Array.isArray(e.passives) ? e.passives : [],
      rings: e.rings as LeaderboardRunEntry['rings'],
      victory: Boolean(e.victory),
    });
  }
  return valid.slice(0, 50);
}

function sanitizeWishlist(raw: unknown): SpiritId[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<SpiritId>();
  const out: SpiritId[] = [];
  for (const id of raw) {
    if (
      typeof id === 'string' &&
      Object.prototype.hasOwnProperty.call(SPIRIT_MAP, id) &&
      !seen.has(id as SpiritId)
    ) {
      seen.add(id as SpiritId);
      out.push(id as SpiritId);
    }
  }
  return out;
}

function sanitizeFollowedPresets(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const validIds = new Set(GALLERY_PRESETS.map((p) => p.id));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of raw) {
    if (typeof id === 'string' && validIds.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/**
 * Parses and strictly validates either a single-line `AURA1:...` save code
 * or an exported `.json` save file. Never mutates localStorage.
 */
export function parseSaveInput(rawInput: string): SaveParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      code: 'empty',
      message: '请先粘贴存档码或选择存档文件。',
    };
  }

  let sourceKind: 'code' | 'json' = 'json';
  let jsonText = trimmed;

  // Support single-line save code (tolerant of accidental whitespace/newlines from mobile chat apps)
  const compact = trimmed.replace(/\s+/g, '');
  if (compact.startsWith(SAVE_CODE_PREFIX)) {
    sourceKind = 'code';
    const body = compact.slice(SAVE_CODE_PREFIX.length);
    if (!body) {
      return {
        ok: false,
        code: 'format',
        message: '存档码内容为空，请确认是否完整复制了整段 AURA1 存档码。',
      };
    }
    try {
      const bytes = base64UrlToBytes(body);
      jsonText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return {
        ok: false,
        code: 'format',
        message: '存档码解码失败：可能复制遗漏了首尾字符或包含乱码，请重新完整复制。',
      };
    }
  } else if (!trimmed.startsWith('{')) {
    return {
      ok: false,
      code: 'format',
      message: '无法识别该文本格式：请粘贴以 AURA1: 开头的存档码，或导入导出的 .json 存档文件。',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      ok: false,
      code: 'format',
      message: '存档 JSON 结构解析失败：内容可能不完整或格式受损。',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      code: 'format',
      message: '存档结构异常，无法读取有效进度。',
    };
  }

  const env = parsed as Partial<SaveEnvelope> & { app?: unknown; schemaVersion?: unknown };
  if (env.app !== SAVE_APP_ID) {
    return {
      ok: false,
      code: 'wrong_app',
      message: '此存档不属于《器灵布阵 · Aura Array》，已拒绝导入以保护现有进度。',
    };
  }

  if (env.schemaVersion !== SAVE_SCHEMA_VERSION) {
    return {
      ok: false,
      code: 'unsupported_version',
      message: `暂不支持该存档架构版本（v${String(env.schemaVersion ?? '?')}），请使用匹配版本。`,
    };
  }

  if (
    typeof env.checksum !== 'string' ||
    !/^[0-9a-fA-F]{8}$/.test(env.checksum) ||
    !env.data ||
    typeof env.data !== 'object'
  ) {
    return {
      ok: false,
      code: 'corrupt_data',
      message: '存档缺少校验码或核心数据段，已阻止覆盖。',
    };
  }

  // Strict FNV-1a checksum verification against normalized JSON.stringify(data)
  const expectedChecksum = computeFnv1aHex(canonicalStringify(env.data));
  if (expectedChecksum !== env.checksum.toLowerCase()) {
    return {
      ok: false,
      code: 'checksum_mismatch',
      message: '存档校验失败：内容可能不完整或已被手动修改，已阻止覆盖现有存档。',
    };
  }

  const rawData = env.data as Partial<SaveDataPayload>;
  const meta = sanitizeMeta(rawData.meta);
  const leaderboard = sanitizeLeaderboard(rawData.leaderboard);
  const wishlist = sanitizeWishlist(rawData.wishlist);
  const followedPresets = sanitizeFollowedPresets(rawData.followedPresets);
  if (!meta || !leaderboard || !wishlist || typeof rawData.tutorialDone !== 'boolean') {
    return {
      ok: false,
      code: 'corrupt_data',
      message: '存档内部字段不完整，未能通过安全校验，现有存档保持不变。',
    };
  }

  const cleanData: SaveDataPayload = {
    meta,
    leaderboard,
    wishlist,
    followedPresets,
    tutorialDone: rawData.tutorialDone,
  };

  const exportedAt =
    typeof env.exportedAt === 'string' && !Number.isNaN(Date.parse(env.exportedAt))
      ? env.exportedAt
      : new Date().toISOString();

  return {
    ok: true,
    sourceKind,
    envelope: {
      app: SAVE_APP_ID,
      schemaVersion: SAVE_SCHEMA_VERSION,
      exportedAt,
      checksum: expectedChecksum,
      summary: computeSummary(cleanData),
      data: cleanData,
    },
  };
}

/**
 * Overwrites all 4 localStorage keys atomically with the validated envelope.
 */
export function applySaveEnvelope(envelope: SaveEnvelope): void {
  const { meta, leaderboard, wishlist, followedPresets, tutorialDone } = envelope.data;
  saveMetaProfile(meta);
  try {
    window.localStorage.setItem(STORAGE_KEYS.leaderboard, JSON.stringify(leaderboard));
  } catch {
    // Ignore restricted storage failures
  }
  saveWishlist(wishlist);
  saveFollowedPresets(followedPresets ?? []);
  try {
    if (tutorialDone) {
      window.localStorage.setItem(STORAGE_KEYS.tutorialDone, '1');
    } else {
      window.localStorage.removeItem(STORAGE_KEYS.tutorialDone);
    }
  } catch {
    // Ignore restricted storage failures
  }
}
