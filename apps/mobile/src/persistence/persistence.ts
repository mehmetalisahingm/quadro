import { parseState, serializeState, type GameState } from "@quadro/words-engine";

import { LOCALE_PREFERENCES, type LocalePreference } from "../i18n";
import { EMPTY_PROGRESS, parseProgress, type Mode, type Progress } from "../progress/progress";
import type { KeyValueStore } from "./keyValue";

/**
 * Yerel kayıt (#208). Üç ayrı kayıt tutulur; biri bozulsa diğerleri etkilenmez:
 * - oyun: süren oyunun tam durumu (motorun sürümlü snapshot'ı) ve bir önceki iyi kayıt (yedek),
 * - rekorlar: destekli ve desteksiz en yüksek skor ayrı, istatistikler,
 * - ayarlar: titreşim, öğretici görüldü mü,
 * - ilerleme (#217): XP, sezon, görevler, seri.
 *
 * Kayıttaki hiçbir değere körü körüne güvenilmez: her okuma doğrulanır, bozuk kayıt yok sayılır.
 */
export const KEYS = {
  game: "quadro-words:game:v1",
  gameBackup: "quadro-words:game:v1:backup",
  gameMeta: "quadro-words:game-meta:v1",
  records: "quadro-words:records:v1",
  settings: "quadro-words:settings:v1",
  progress: "quadro-words:progress:v1",
} as const;

/** Oyun yuvası: her modun süren oyunu ayrı kaydedilir. Sonsuz mod eski anahtarları kullanır (#208 kayıtları korunur). */
export type GameSlot = Mode;
const GAME_SLOTS: readonly GameSlot[] = ["endless", "daily", "weekly"];
function gameKeys(slot: GameSlot) {
  if (slot === "endless") return { game: KEYS.game, backup: KEYS.gameBackup, meta: KEYS.gameMeta };
  return { game: `${KEYS.game}:${slot}`, backup: `${KEYS.game}:${slot}:backup`, meta: `${KEYS.gameMeta}:${slot}` };
}

export type Records = {
  readonly version: 1;
  /** Kurtarma (ödüllü devam) kullanılmadan alınan en yüksek skor. */
  readonly best: number;
  /** Kurtarma kullanılan oyunların en yüksek skoru; ayrı tutulur ve ayrı gösterilir (#202). */
  readonly bestAssisted: number;
  readonly games: number;
  readonly words: number;
  /** En uzun kelimenin harf sayısı (kelimenin kendisi değil; paylaşım spoilersız kalır). */
  readonly longestWord: number;
};

export type Settings = {
  readonly version: 1;
  readonly haptics: boolean;
  readonly tutorialSeen: boolean;
  /** Arayüz dili tercihi (#216). Eski kayıtlarda yoksa "system". */
  readonly locale: LocalePreference;
  /** Son açılan mod (#217). Eski kayıtlarda yoksa sonsuz. */
  readonly mode: GameSlot;
};

/** Süren oyunun motor dışı bilgileri: paylaşım ve rekor ayrımı için. */
export type GameMeta = {
  readonly longestWord: number;
  readonly assisted: boolean;
  /** Oyun bir kez bitip sayıldı. Karıştırma (#215) bitmiş oyunu sürdürebilir; ikinci bitiş yeni oyun sayılmaz. */
  readonly counted?: true;
  /** Oyuna özgü kimlik: aynı tohumla yeniden oynanan günlük oyunun hamleleri ayrı sayılır. Eski kayıtlarda yok. */
  readonly gameId?: string;
  /** Günlük oyunda gün, haftalıkta hafta numarası: dönem geçince eski oyun devam ettirilmez. */
  readonly period?: number;
};
export const EMPTY_META: GameMeta = { longestWord: 0, assisted: false };

export const EMPTY_RECORDS: Records = { version: 1, best: 0, bestAssisted: 0, games: 0, words: 0, longestWord: 0 };
export const DEFAULT_SETTINGS: Settings = { version: 1, haptics: true, tutorialSeen: false, locale: "system", mode: "endless" };

export type LoadResult =
  | { readonly state: GameState; readonly meta: GameMeta; readonly source: "main" | "backup" }
  | { readonly state: null; readonly source: "none" | "corrupt" };

const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

function parseJson(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function createPersistence(store: KeyValueStore) {
  const safeGet = (key: string): string | null => {
    try {
      return store.get(key);
    } catch {
      return null;
    }
  };
  const safeSet = (key: string, value: string): boolean => {
    try {
      store.set(key, value);
      return true;
    } catch {
      return false;
    }
  };
  const safeRemove = (key: string) => {
    try {
      store.remove(key);
    } catch {
      // Silinemeyen kayıt bir sonraki okumada doğrulamadan geçemezse yine yok sayılır.
    }
  };

  /**
   * Süren oyunu yükler: önce ana kayıt, o bozuksa yedek. Bitmiş oyun devam ettirilmez.
   * İkisi de bozuksa `corrupt` döner ve çağıran yeni oyun başlatır.
   */
  function loadGame(slot: GameSlot): LoadResult {
    const keys = gameKeys(slot);
    const mainRaw = safeGet(keys.game);
    const main = mainRaw ? parseState(mainRaw) : null;
    if (main && !main.over) return { state: main, meta: loadMeta(slot), source: "main" };
    const backupRaw = safeGet(keys.backup);
    const backup = backupRaw ? parseState(backupRaw) : null;
    if (backup && !backup.over) return { state: backup, meta: loadMeta(slot), source: "backup" };
    if (main?.over || backup?.over) return { state: null, source: "none" };
    return { state: null, source: mainRaw || backupRaw ? "corrupt" : "none" };
  }

  /**
   * Her hamlede çağrılır. Önce mevcut ana kayıt (doğrulanırsa) yedeğe alınır, sonra yeni durum
   * yazılır. Her yazma tek başına atomik olduğu için süreç arada öldürülse bile en az bir geçerli
   * kayıt kalır.
   */
  function saveGame(state: GameState, meta: GameMeta, slot: GameSlot): boolean {
    const keys = gameKeys(slot);
    const current = safeGet(keys.game);
    if (current && parseState(current)) safeSet(keys.backup, current);
    safeSet(keys.meta, JSON.stringify(meta));
    return safeSet(keys.game, serializeState(state));
  }

  function loadMeta(slot: GameSlot = "endless"): GameMeta {
    const m = parseJson(safeGet(gameKeys(slot).meta));
    if (!m || !isCount(m.longestWord) || typeof m.assisted !== "boolean") return EMPTY_META;
    const meta: { longestWord: number; assisted: boolean; gameId?: string; period?: number; counted?: true } = { longestWord: m.longestWord, assisted: m.assisted };
    if (typeof m.gameId === "string" && m.gameId.length > 0 && m.gameId.length <= 64) meta.gameId = m.gameId;
    if (isCount(m.period)) meta.period = m.period;
    if (m.counted === true) meta.counted = true;
    return meta;
  }

  function clearGame(slot: GameSlot) {
    const keys = gameKeys(slot);
    safeRemove(keys.game);
    safeRemove(keys.backup);
    safeRemove(keys.meta);
  }

  function loadRecords(): Records {
    const r = parseJson(safeGet(KEYS.records));
    if (!r || r.version !== 1) return EMPTY_RECORDS;
    const fields = ["best", "bestAssisted", "games", "words", "longestWord"] as const;
    if (!fields.every((field) => isCount(r[field]))) return EMPTY_RECORDS;
    return r as unknown as Records;
  }

  /** Bir hamlenin kelimeleri: toplam kelime ve en uzun kelime güncellenir. */
  function recordWords(records: Records, lengths: readonly number[]): Records {
    if (lengths.length === 0) return records;
    const next: Records = {
      ...records,
      words: records.words + lengths.length,
      longestWord: Math.max(records.longestWord, ...lengths),
    };
    safeSet(KEYS.records, JSON.stringify(next));
    return next;
  }

  /**
   * Oyun bittiğinde (ya da yeni oyuna geçildiğinde) skor ilgili rekora işlenir.
   * `counted`: bu oyun daha önce bitip sayıldıysa yalnız rekor güncellenir, oyun sayısı artmaz.
   */
  function recordGameEnd(records: Records, score: number, assisted: boolean, counted = false): Records {
    const next: Records = {
      ...records,
      games: records.games + (counted ? 0 : 1),
      best: assisted ? records.best : Math.max(records.best, score),
      bestAssisted: assisted ? Math.max(records.bestAssisted, score) : records.bestAssisted,
    };
    safeSet(KEYS.records, JSON.stringify(next));
    return next;
  }

  function loadSettings(): Settings {
    const s = parseJson(safeGet(KEYS.settings));
    if (!s || s.version !== 1 || typeof s.haptics !== "boolean" || typeof s.tutorialSeen !== "boolean") return DEFAULT_SETTINGS;
    // Dil alanı sonradan eklendi: yoksa ya da tanınmıyorsa cihaz dili.
    const locale = LOCALE_PREFERENCES.includes(s.locale as LocalePreference) ? (s.locale as LocalePreference) : "system";
    const mode = GAME_SLOTS.includes(s.mode as GameSlot) ? (s.mode as GameSlot) : "endless";
    return { version: 1, haptics: s.haptics, tutorialSeen: s.tutorialSeen, locale, mode };
  }

  function saveSettings(settings: Settings) {
    safeSet(KEYS.settings, JSON.stringify(settings));
  }

  /** İlerleme kaydı; bozuk ya da tanınmayan kayıt boş ilerlemeyle başlar. */
  function loadProgress(): Progress {
    return parseProgress(safeGet(KEYS.progress)) ?? EMPTY_PROGRESS;
  }

  function saveProgress(progress: Progress): boolean {
    return safeSet(KEYS.progress, JSON.stringify(progress));
  }

  /** "Kayıtlı verileri sil": oyun, yedek, rekorlar, ayarlar ve ilerleme cihazdan silinir. */
  function clearAll() {
    for (const key of Object.values(KEYS)) safeRemove(key);
    for (const slot of GAME_SLOTS) clearGame(slot);
  }

  return { loadGame, saveGame, clearGame, loadRecords, recordWords, recordGameEnd, loadSettings, saveSettings, loadProgress, saveProgress, clearAll };
}

export type Persistence = ReturnType<typeof createPersistence>;
