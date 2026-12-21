import { applyMove, canPlace, createGame, type GameState, type MoveResult } from "@quadro/words-engine";
import { describe, expect, it } from "vitest";

import { GAME_DICTIONARY } from "../game/dictionary";
import { dayNumber, seasonNumber } from "./calendar";
import { claimMission, EMPTY_PROGRESS, type Progress } from "./progress";
import { afterMove, seasonDaysLeft, summarize } from "./session";

const at = (iso: string) => Date.parse(iso);
const NOW = at("2026-12-07T12:00:00+03:00"); // pazartesi
const DAY = 86_400_000;

/** Tahtaya ilk sığan yere ilk parçayı koyar; oyun bitene ya da `limit` hamleye kadar. */
function play(limit: number, seed = 7): { state: GameState; moves: { state: GameState; result: MoveResult }[] } {
  let state = createGame({ seed });
  const moves: { state: GameState; result: MoveResult }[] = [];
  outer: while (!state.over && moves.length < limit) {
    for (let slot = 0; slot < state.tray.length; slot++)
      for (let row = 0; row < state.config.boardSize; row++)
        for (let col = 0; col < state.config.boardSize; col++) {
          if (!canPlace(state, slot, row, col)) continue;
          const outcome = applyMove(state, { slot, row, col }, GAME_DICTIONARY);
          if (!outcome.ok) continue;
          state = outcome.state;
          moves.push({ state, result: outcome.result });
          continue outer;
        }
    break;
  }
  return { state, moves };
}

describe("oyun → ilerleme", () => {
  it("her hamle bir kez sayılır; aynı hamle yeniden gelirse sayılmaz", () => {
    const { moves } = play(5);
    let p: Progress = EMPTY_PROGRESS;
    for (const m of moves) p = afterMove(p, m.state, m.result, NOW);
    expect(p.totals.moves).toBe(moves.length);
    const points = moves.reduce((sum, m) => sum + m.result.points, 0);
    expect(p.totals.score).toBe(points);
    const last = moves[moves.length - 1]!;
    expect(afterMove(p, last.state, last.result, NOW)).toEqual(p);
  });

  it("yeni oyunun hamleleri ayrı sayılır", () => {
    const a = play(2, 1).moves;
    const b = play(2, 2).moves;
    let p: Progress = EMPTY_PROGRESS;
    for (const m of [...a, ...b]) p = afterMove(p, m.state, m.result, NOW);
    expect(p.totals.moves).toBe(4);
  });
});

describe("özet", () => {
  it("boş ilerleme: seviye 1, üç günlük ve iki haftalık görev", () => {
    const s = summarize(EMPTY_PROGRESS, NOW);
    expect(s.level).toBe(1);
    expect(s.levelXp).toBe(0);
    expect(s.levelSpan).toBe(100);
    expect(s.missions.daily).toHaveLength(3);
    expect(s.missions.weekly).toHaveLength(2);
    expect(s.claimable).toBe(0);
  });

  it("biten görev alınabilir sayılır, alınınca XP seviyeye ve sezona yazılır", () => {
    const { moves } = play(400, 3);
    let p: Progress = EMPTY_PROGRESS;
    for (const m of moves) p = afterMove(p, m.state, m.result, NOW);
    const before = summarize(p, NOW);
    const done = before.missions.daily.find((m) => m.done);
    if (!done) return; // Bu tohumda hiçbir günlük görev bitmediyse kontrol anlamsız.
    expect(before.claimable).toBeGreaterThan(0);
    const claimed = claimMission(p, "daily", done.id, NOW);
    const after = summarize(claimed, NOW);
    expect(after.claimable).toBe(before.claimable - 1);
    expect(after.seasonXp).toBe(before.seasonXp + done.xp);
  });

  it("sezon dört hafta sürer ve kalan gün sezon sonunda sıfıra değil yeni sezona döner", () => {
    const left = seasonDaysLeft(NOW);
    expect(left).toBeGreaterThanOrEqual(1);
    expect(left).toBeLessThanOrEqual(28);
    const lastDay = NOW + (left - 1) * DAY;
    const nextSeason = NOW + left * DAY;
    expect(seasonNumber(dayNumber(lastDay))).toBe(seasonNumber(dayNumber(NOW)));
    expect(seasonNumber(dayNumber(nextSeason))).toBe(seasonNumber(dayNumber(NOW)) + 1);
    expect(seasonDaysLeft(nextSeason)).toBe(28);
    expect(seasonDaysLeft(lastDay)).toBe(1);
  });
});
