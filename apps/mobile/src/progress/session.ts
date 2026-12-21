import { createGame, type GameState, type MoveResult, type PieceSource } from "@quadro/words-engine";

import { EMPTY_META, type GameMeta, type LoadResult } from "../persistence/persistence";
import { dailySeed, dayNumber, seasonNumber, weeklySeed, weekNumber } from "./calendar";
import { ACHIEVEMENTS, levelForXp, THEMES, xpForLevel, type Metric, type Period } from "./missions";
import { grantAchievements, missionStatus, recordMove, rollover, type MissionStatus, type Mode, type Progress } from "./progress";

/**
 * Oyunla ilerleme arasındaki bağ (#217). Saf: oyun ekranı her başarılı hamlede `afterMove`'u çağırır,
 * sonucu kaydeder. Aynı oyunun (kimlik + sıra numarası) aynı hamlesi ikinci kez sayılmaz.
 * Kimliği olmayan eski sonsuz oyunlarda kimlik tohumdur.
 */
export function afterMove(progress: Progress, after: GameState, result: MoveResult, nowMs: number, mode: Mode = "endless", gameId?: string): Progress {
  const recorded = recordMove(
    progress,
    {
      mode,
      gameId: gameId ?? String(after.seed),
      seq: after.moveCount,
      points: result.points,
      wordLengths: result.words.map((w) => w.word.length),
      over: after.over,
    },
    nowMs,
  );
  return grantAchievements(recorded, nowMs);
}

/** Sezonun bitimine kalan tam gün (bugün dahil). Sezon dört hafta, hafta pazartesi başlar. */
export function seasonDaysLeft(nowMs: number): number {
  const day = dayNumber(nowMs);
  const nextSeasonFirstWeek = (seasonNumber(day) + 1) * 4;
  // weekNumber(d) = floor((d + 3) / 7) → haftanın ilk günü 7w − 3.
  return 7 * nextSeasonFirstWeek - 3 - day;
}

export type ProgressSummary = {
  readonly level: number;
  /** Bu seviyede kazanılan XP ve bir sonraki seviyeye gereken toplam. */
  readonly levelXp: number;
  readonly levelSpan: number;
  readonly seasonXp: number;
  readonly seasonDaysLeft: number;
  readonly streak: number;
  readonly bestStreak: number;
  /** Bugünün günlük oyunu bitirildi mi (ödül ve seri işlendi mi). */
  readonly dailyDone: boolean;
  readonly missions: Readonly<Record<Period, readonly MissionStatus[]>>;
  /** Alınmayı bekleyen görev ödülü sayısı (ekrandaki rozet için). */
  readonly claimable: number;
  /** Temalar: hangi seviyede açıldığı, açık mı, seçili mi. */
  readonly themes: readonly { readonly id: string; readonly level: number; readonly unlocked: boolean; readonly selected: boolean }[];
  readonly theme: string;
  /** Başarımlar: ilerleme ve kazanıldı mı (ödül kendiliğinden ve bir kez verilir). */
  readonly achievements: readonly { readonly id: string; readonly metric: Metric; readonly target: number; readonly xp: number; readonly value: number; readonly earned: boolean }[];
};

export function summarize(progress: Progress, nowMs: number): ProgressSummary {
  const p = rollover(progress, nowMs);
  const level = levelForXp(p.xp);
  const daily = missionStatus(p, "daily", nowMs);
  const weekly = missionStatus(p, "weekly", nowMs);
  return {
    level,
    levelXp: p.xp - xpForLevel(level),
    levelSpan: xpForLevel(level + 1) - xpForLevel(level),
    seasonXp: p.season.xp,
    seasonDaysLeft: seasonDaysLeft(nowMs),
    streak: p.streak.count,
    bestStreak: p.streak.best,
    dailyDone: p.claimed.includes(`daily-game:${dayNumber(nowMs)}`),
    missions: { daily, weekly },
    claimable: [...daily, ...weekly].filter((m) => m.done && !m.claimed).length,
    themes: THEMES.map((t) => ({ id: t.id, level: t.level, unlocked: t.level <= level, selected: p.theme === t.id })),
    theme: p.theme,
    achievements: ACHIEVEMENTS.map((a) => ({ ...a, value: Math.min(p.totals[a.metric], a.target), earned: p.claimed.includes(a.id) })),
  };
}

/** Modun dönemi: günlükte Türkiye günü, haftalıkta hafta. Sonsuz modda dönem yoktur. */
export function periodFor(mode: Mode, nowMs: number): number | undefined {
  const day = dayNumber(nowMs);
  return mode === "daily" ? day : mode === "weekly" ? weekNumber(day) : undefined;
}

/**
 * Mod açılırken oynanacak oyun. Günlük ve haftalık tahta herkeste aynı tohumla başlar; kayıtlı oyun
 * başka döneme aitse (dün başlanmış günlük oyun) devam ettirilmez, yeni dönemin tahtası açılır.
 * `newId` her yeni oyuna ayrı kimlik verir: aynı günlük tahta yeniden oynanınca yeni oyunun hamleleri de
 * sayılır, ama aynı oyunun bir hamlesi (ör. yedekten dönüşte) iki kez sayılmaz.
 */
export function openModeGame(
  mode: Mode,
  loaded: LoadResult,
  nowMs: number,
  newId: () => string,
  randomSeed: () => number,
  source?: PieceSource,
): { state: GameState; meta: GameMeta; resumed: boolean } {
  const period = periodFor(mode, nowMs);
  if (loaded.state && (mode === "endless" || loaded.meta.period === period)) return { state: loaded.state, meta: loaded.meta, resumed: true };
  return newModeGame(mode, nowMs, newId, randomSeed, source);
}

/** `source`: oyunun parça üreticisi (#206); verilmezse motorun varsayılanı. */
export function newModeGame(mode: Mode, nowMs: number, newId: () => string, randomSeed: () => number, source?: PieceSource): { state: GameState; meta: GameMeta; resumed: false } {
  const period = periodFor(mode, nowMs);
  const day = dayNumber(nowMs);
  const seed = mode === "daily" ? dailySeed(day) : mode === "weekly" ? weeklySeed(day) : randomSeed();
  const meta: GameMeta = period === undefined ? { ...EMPTY_META, gameId: newId() } : { ...EMPTY_META, gameId: newId(), period };
  return { state: createGame({ seed, ...(source ? { source } : {}) }), meta, resumed: false };
}
