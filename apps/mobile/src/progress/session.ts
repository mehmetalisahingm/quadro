import type { GameState, MoveResult } from "@quadro/words-engine";

import { dayNumber, seasonNumber } from "./calendar";
import { levelForXp, xpForLevel, type Period } from "./missions";
import { grantAchievements, missionStatus, recordMove, rollover, type MissionStatus, type Mode, type Progress } from "./progress";

/**
 * Oyunla ilerleme arasındaki bağ (#217). Saf: oyun ekranı her başarılı hamlede `afterMove`'u çağırır,
 * sonucu kaydeder. Oyun kimliği tohumdur; aynı oyunun aynı hamlesi ikinci kez sayılmaz.
 */
export function afterMove(progress: Progress, after: GameState, result: MoveResult, nowMs: number, mode: Mode = "endless"): Progress {
  const recorded = recordMove(
    progress,
    {
      mode,
      gameId: String(after.seed),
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
  readonly missions: Readonly<Record<Period, readonly MissionStatus[]>>;
  /** Alınmayı bekleyen görev ödülü sayısı (ekrandaki rozet için). */
  readonly claimable: number;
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
    missions: { daily, weekly },
    claimable: [...daily, ...weekly].filter((m) => m.done && !m.claimed).length,
  };
}
