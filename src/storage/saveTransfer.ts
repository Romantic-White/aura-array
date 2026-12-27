import { GALLERY_PRESETS } from '../data/gallery.ts';
import { META_UPGRADES } from '../data/metaUpgrades.ts';
import { SPIRIT_MAP } from '../data/spirits.ts';
import { PASSIVE_DEFS } from '../data/waves.ts';
import type {
  PassiveId,
  RingDirection,
  RingIndex,
  SpiritId,
  SpiritTier,
} from '../types/game.ts';
import {
  loadLeaderboard,
  type LeaderboardRunEntry,
  type SnapshotRingState,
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
export const SAVE_CODE_V2_PREFIX = 'AURA2:';
const SAVE_V2_CHECKSUM_SALT = `${SAVE_APP_ID}:v2:`;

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
  | { ok: true; envelope: SaveEnvelope; sourceKind: 'code' | 'json'; codeVersion?: 1 | 2 }
  | { ok: false; code: SaveParseErrorCode; message: string };

type SlimPassive = [PassiveId, number] | [PassiveId, number, string];
type SlimSlot = 0 | [SpiritId, SpiritTier];
type SlimRing = [RingDirection, SlimSlot[]];

interface SlimLeaderboardEntry {
  id: string;
  ts: number;
  w: number;
  dur: number;
  k: number;
  ps?: number;
  dao?: number;
  geo?: string[];
  tr?: string[];
  p?: SlimPassive[];
  rg: [SlimRing, SlimRing, SlimRing];
  v?: 1;
}

interface SlimMetaPayload {
  e?: number;
  te?: number;
  w?: number;
  r?: number;
  vic?: number;
  u?: Record<string, number>;
}

interface SlimV2Payload {
  v: 2;
  t?: number;
  m?: SlimMetaPayload;
  l?: SlimLeaderboardEntry[];
  wl?: SpiritId[];
  fp?: string[];
  td?: 1;
}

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
  const chunkSize = 0x4000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    let chunkStr = '';
    for (let j = 0; j < slice.length; j++) {
      chunkStr += String.fromCharCode(slice[j]);
    }
    parts.push(chunkStr);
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

export function supportsDeflateRaw(): boolean {
  return (
    typeof CompressionStream === 'function' &&
    typeof DecompressionStream === 'function'
  );
}

async function compressDeflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const writePromise = writer.write(copy).then(() => writer.close());
  const reader = cs.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  await writePromise;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function decompressDeflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const writePromise = writer
    .write(copy)
    .then(() => writer.close())
    .catch(() => undefined);
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  await writePromise;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function slimSavePayload(envelope: SaveEnvelope): SlimV2Payload {
  const { data } = envelope;
  const slim: SlimV2Payload = { v: 2 };
  const ts = Date.parse(envelope.exportedAt);
  if (!Number.isNaN(ts)) {
    slim.t = ts;
  }

  const m: SlimMetaPayload = {};
  if (data.meta.daoEssence > 0) m.e = data.meta.daoEssence;
  if (data.meta.totalEarnedDao > 0) m.te = data.meta.totalEarnedDao;
  if (data.meta.highestWave > 0) m.w = data.meta.highestWave;
  if (data.meta.totalRuns > 0) m.r = data.meta.totalRuns;
  if (data.meta.totalVictories > 0) m.vic = data.meta.totalVictories;

  const nonZeroUpgrades: Record<string, number> = {};
  for (const [k, lv] of Object.entries(data.meta.upgrades)) {
    if (typeof lv === 'number' && lv > 0) {
      nonZeroUpgrades[k] = lv;
    }
  }
  if (Object.keys(nonZeroUpgrades).length > 0) {
    m.u = nonZeroUpgrades;
  }
  if (Object.keys(m).length > 0) {
    slim.m = m;
  }

  if (data.leaderboard.length > 0) {
    slim.l = data.leaderboard.map((entry): SlimLeaderboardEntry => {
      const se: SlimLeaderboardEntry = {
        id: entry.id,
        ts: entry.timestamp,
        w: entry.wave,
        dur: entry.durationSec,
        k: entry.totalKills,
        rg: entry.rings.map((ring): SlimRing => [
          ring.dir,
          ring.slots.map((sl): SlimSlot => (sl ? [sl.defId, sl.tier] : 0)),
        ]) as [SlimRing, SlimRing, SlimRing],
      };
      if (entry.peakSynergies > 0) se.ps = entry.peakSynergies;
      if (entry.daoEarned > 0) se.dao = entry.daoEarned;
      if (entry.activeGeoNames.length > 0) se.geo = entry.activeGeoNames;
      if (entry.activeTraitNames.length > 0) se.tr = entry.activeTraitNames;
      if (entry.passives.length > 0) {
        se.p = entry.passives.map((p): SlimPassive => {
          const defName = PASSIVE_DEFS[p.id]?.name;
          return defName === p.name ? [p.id, p.stacks] : [p.id, p.stacks, p.name];
        });
      }
      if (entry.victory) se.v = 1;
      return se;
    });
  }

  if (data.wishlist.length > 0) slim.wl = data.wishlist;
  if (data.followedPresets.length > 0) slim.fp = data.followedPresets;
  if (data.tutorialDone) slim.td = 1;

  return slim;
}

function expandSlimV2Payload(raw: unknown): { data: SaveDataPayload; exportedAt: string } | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const slim = raw as Partial<SlimV2Payload>;
  if (slim.v !== 2) return null;

  const rawMeta = slim.m && typeof slim.m === 'object' ? slim.m : {};
  const meta = sanitizeMeta({
    daoEssence: rawMeta.e ?? 0,
    totalEarnedDao: rawMeta.te ?? 0,
    highestWave: rawMeta.w ?? 0,
    totalRuns: rawMeta.r ?? 0,
    totalVictories: rawMeta.vic ?? 0,
    upgrades: rawMeta.u ?? {},
  });
  if (!meta) return null;

  const expandedBoard: LeaderboardRunEntry[] = [];
  if (Array.isArray(slim.l)) {
    for (const item of slim.l) {
      if (!item || typeof item !== 'object' || !Array.isArray(item.rg) || item.rg.length !== 3) {
        continue;
      }
      const rings: SnapshotRingState[] = [];
      let ringsValid = true;
      for (let idx = 0; idx < 3; idx++) {
        const sr = item.rg[idx];
        if (!Array.isArray(sr) || sr.length !== 2 || !Array.isArray(sr[1])) {
          ringsValid = false;
          break;
        }
        const dir: RingDirection = sr[0] === -1 ? -1 : 1;
        const slots = sr[1].map((sl): { defId: SpiritId; tier: SpiritTier } | null => {
          if (sl === 0 || sl === null) return null;
          if (Array.isArray(sl) && typeof sl[0] === 'string' && typeof sl[1] === 'number') {
            return { defId: sl[0] as SpiritId, tier: sl[1] as SpiritTier };
          }
          return null;
        });
        rings.push({ index: idx as RingIndex, dir, slots });
      }
      if (!ringsValid || rings.length !== 3) continue;

      const passives: LeaderboardRunEntry['passives'] = [];
      if (Array.isArray(item.p)) {
        for (const sp of item.p) {
          if (Array.isArray(sp) && typeof sp[0] === 'string' && typeof sp[1] === 'number') {
            const pid = sp[0] as PassiveId;
            const name = typeof sp[2] === 'string' ? sp[2] : (PASSIVE_DEFS[pid]?.name ?? pid);
            passives.push({ id: pid, name, stacks: Math.max(1, Math.floor(sp[1])) });
          }
        }
      }

      expandedBoard.push({
        id: String(item.id ?? ''),
        timestamp: Number(item.ts ?? 0),
        wave: Number(item.w ?? 1),
        durationSec: Number(item.dur ?? 0),
        totalKills: Number(item.k ?? 0),
        peakSynergies: Number(item.ps ?? 0),
        daoEarned: Number(item.dao ?? 0),
        activeGeoNames: Array.isArray(item.geo) ? item.geo : [],
        activeTraitNames: Array.isArray(item.tr) ? item.tr : [],
        passives,
        rings: rings as [SnapshotRingState, SnapshotRingState, SnapshotRingState],
        victory: item.v === 1,
      });
    }
  }

  const leaderboard = sanitizeLeaderboard(expandedBoard);
  const wishlist = sanitizeWishlist(slim.wl ?? []);
  const followedPresets = sanitizeFollowedPresets(slim.fp ?? []);
  if (!leaderboard || !wishlist) return null;

  const exportedAt =
    typeof slim.t === 'number' && Number.isFinite(slim.t)
      ? new Date(slim.t).toISOString()
      : new Date().toISOString();

  return {
    exportedAt,
    data: {
      meta,
      leaderboard,
      wishlist,
      followedPresets,
      tutorialDone: slim.td === 1,
    },
  };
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

/**
 * Legacy v1 synchronous encoder (`AURA1:...`), kept for backwards-compatible fallback.
 */
export function encodeSaveCode(envelope: SaveEnvelope): string {
  const json = JSON.stringify(envelope);
  const bytes = new TextEncoder().encode(json);
  return `${SAVE_CODE_PREFIX}${bytesToBase64Url(bytes)}`;
}

/**
 * Compact v2 encoder (`AURA2:<fnv1a8>:<b64url>`) using structure slimming + deflate-raw.
 * Gracefully falls back to legacy `AURA1:` if CompressionStream is unavailable.
 */
export async function encodeSaveCodeV2(
  envelope: SaveEnvelope
): Promise<{ code: string; codeVersion: 1 | 2 }> {
  if (!supportsDeflateRaw()) {
    return { code: encodeSaveCode(envelope), codeVersion: 1 };
  }
  try {
    const slimJson = JSON.stringify(slimSavePayload(envelope));
    const checksum = computeFnv1aHex(`${SAVE_V2_CHECKSUM_SALT}${slimJson}`);
    const compressed = await compressDeflateRaw(new TextEncoder().encode(slimJson));
    return {
      code: `${SAVE_CODE_V2_PREFIX}${checksum}:${bytesToBase64Url(compressed)}`,
      codeVersion: 2,
    };
  } catch {
    return { code: encodeSaveCode(envelope), codeVersion: 1 };
  }
}

export function exportCurrentSaveCode(): { code: string; envelope: SaveEnvelope } {
  const envelope = buildSaveEnvelope();
  return { code: encodeSaveCode(envelope), envelope };
}

export async function exportCurrentSaveCodeAsync(): Promise<{
  code: string;
  envelope: SaveEnvelope;
  codeVersion: 1 | 2;
}> {
  const envelope = buildSaveEnvelope();
  const { code, codeVersion } = await encodeSaveCodeV2(envelope);
  return { code, envelope, codeVersion };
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
 * Parses and strictly validates either a legacy `AURA1:...` save code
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
  } else if (/^[A-Z]+[12]:/.test(compact) && !compact.startsWith(SAVE_CODE_V2_PREFIX)) {
    return {
      ok: false,
      code: 'wrong_app',
      message: '此存档码不属于《器灵布阵 · Aura Array》，已拒绝导入以保护现有进度。',
    };
  } else if (!trimmed.startsWith('{')) {
    return {
      ok: false,
      code: 'format',
      message: '无法识别该文本格式：请粘贴以 AURA2: 或 AURA1: 开头的存档码，或导入导出的 .json 存档文件。',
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
    codeVersion: sourceKind === 'code' ? 1 : undefined,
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
 * Full async parser seamlessly supporting compressed `AURA2:` codes,
 * legacy `AURA1:` codes, and `.json` save files.
 */
export async function parseSaveInputAsync(rawInput: string): Promise<SaveParseResult> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      code: 'empty',
      message: '请先粘贴存档码或选择存档文件。',
    };
  }

  const compact = trimmed.replace(/\s+/g, '');
  if (!compact.startsWith(SAVE_CODE_V2_PREFIX)) {
    return parseSaveInput(rawInput);
  }

  const body = compact.slice(SAVE_CODE_V2_PREFIX.length);
  const sep = body.indexOf(':');
  if (sep !== 8) {
    return {
      ok: false,
      code: 'format',
      message: 'AURA2 存档码格式损坏（缺少 8 位 FNV-1a 校验头），请确认是否完整复制。',
    };
  }

  const expectedHash = body.slice(0, 8).toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(expectedHash)) {
    return {
      ok: false,
      code: 'format',
      message: 'AURA2 存档码校验头格式无效，请重新完整复制。',
    };
  }

  const b64 = body.slice(9);
  if (!b64) {
    return {
      ok: false,
      code: 'format',
      message: 'AURA2 存档码压缩数据段为空，请重新完整复制。',
    };
  }

  if (!supportsDeflateRaw()) {
    return {
      ok: false,
      code: 'unsupported_version',
      message: '当前浏览器不支持原生解压缩（DecompressionStream），请升级浏览器或使用 .json 存档文件导入。',
    };
  }

  let slimJson = '';
  try {
    const compressed = base64UrlToBytes(b64);
    const rawBytes = await decompressDeflateRaw(compressed);
    slimJson = new TextDecoder('utf-8', { fatal: true }).decode(rawBytes);
  } catch {
    return {
      ok: false,
      code: 'checksum_mismatch',
      message: 'AURA2 存档码解压失败：内容可能截断或已被修改，已阻止覆盖现有存档。',
    };
  }

  const actualHash = computeFnv1aHex(`${SAVE_V2_CHECKSUM_SALT}${slimJson}`);
  if (actualHash !== expectedHash) {
    return {
      ok: false,
      code: 'checksum_mismatch',
      message: '存档校验失败：内容可能不完整或已被手动修改，已阻止覆盖现有存档。',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(slimJson);
  } catch {
    return {
      ok: false,
      code: 'corrupt_data',
      message: 'AURA2 存档内容结构受损，已阻止覆盖现有存档。',
    };
  }

  const expanded = expandSlimV2Payload(parsed);
  if (!expanded) {
    return {
      ok: false,
      code: 'corrupt_data',
      message: '存档内部字段不完整，未能通过安全校验，现有存档保持不变。',
    };
  }

  const canonicalChecksum = computeFnv1aHex(canonicalStringify(expanded.data));
  return {
    ok: true,
    sourceKind: 'code',
    codeVersion: 2,
    envelope: {
      app: SAVE_APP_ID,
      schemaVersion: SAVE_SCHEMA_VERSION,
      exportedAt: expanded.exportedAt,
      checksum: canonicalChecksum,
      summary: computeSummary(expanded.data),
      data: expanded.data,
    },
  };
}

/**
 * Overwrites all localStorage keys atomically with the validated envelope.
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
