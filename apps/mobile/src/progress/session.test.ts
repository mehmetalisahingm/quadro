import { applyMove, canPlace, createGame, makePiece, type GameState, type MoveResult, type PieceSource } from "@quadro/words-engine";
import { describe, expect, it } from "vitest";

import { GAME_DICTIONARY } from "../game/dictionary";
import { dailySeed, dayNumber, seasonNumber } from "./calendar";
import { claimMission, completeDaily, EMPTY_PROGRESS, type Progress } from "./progress";
import { afterMove, openModeGame, seasonDaysLeft, summarize } from "./session";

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

describe("modlar", () => {
  let n = 0;
  const id = () => `id${++n}`;
  const rnd = () => 12345;
  const none = { state: null, source: "none" } as const;

  it("günlük tahta herkeste aynı, ertesi gün farklı; sonsuz mod rastgele tohumla başlar", () => {
    const a = openModeGame("daily", none, NOW, id, rnd);
    const b = openModeGame("daily", none, NOW + 3_600_000, id, rnd);
    const tomorrow = openModeGame("daily", none, NOW + DAY, id, rnd);
    expect(a.state.seed).toBe(dailySeed(dayNumber(NOW)));
    expect(b.state.seed).toBe(a.state.seed);
    expect(tomorrow.state.seed).not.toBe(a.state.seed);
    expect(a.meta.period).toBe(dayNumber(NOW));
    expect(a.meta.gameId).not.toBe(b.meta.gameId);
    const endless = openModeGame("endless", none, NOW, id, rnd);
    expect(endless.state.seed).toBe(12345);
    expect(endless.meta.period).toBeUndefined();
  });

  it("kayıtlı günlük oyun aynı gün sürer, ertesi gün yeni tahta açılır", () => {
    const first = openModeGame("daily", none, NOW, id, rnd);
    const loaded = { state: first.state, meta: first.meta, source: "main" } as const;
    expect(openModeGame("daily", loaded, NOW + 3_600_000, id, rnd).resumed).toBe(true);
    const next = openModeGame("daily", loaded, NOW + DAY, id, rnd);
    expect(next.resumed).toBe(false);
    expect(next.meta.period).toBe(dayNumber(NOW) + 1);
  });

  it("yeni oyun verilen parça üreticisiyle başlar (#206)", () => {
    const zs: PieceSource = (rng, { id: pieceId }) => ({ piece: makePiece(pieceId, "single", ["Z"]), rng: (rng + 1) >>> 0 });
    for (const mode of ["endless", "daily", "weekly"] as const) {
      const game = openModeGame(mode, none, NOW, id, rnd, zs);
      expect(game.state.tray.map((p) => p.cells.map((c) => c.letter).join(""))).toEqual(["Z", "Z", "Z"]);
    }
  });

  it("haftalık tahta hafta boyunca aynı", () => {
    const mon = openModeGame("weekly", none, NOW, id, rnd);
    const sun = openModeGame("weekly", none, NOW + 6 * DAY, id, rnd);
    const nextMon = openModeGame("weekly", none, NOW + 7 * DAY, id, rnd);
    expect(sun.state.seed).toBe(mon.state.seed);
    expect(nextMon.state.seed).not.toBe(mon.state.seed);
  });

  it("günlük oyun bitince seri ve günlük ödül bir kez işlenir", () => {
    let p: Progress = EMPTY_PROGRESS;
    p = completeDaily(p, dayNumber(NOW), NOW);
    expect(summarize(p, NOW).dailyDone).toBe(true);
    expect(summarize(p, NOW).streak).toBe(1);
    expect(completeDaily(p, dayNumber(NOW), NOW + 3_600_000).xp).toBe(p.xp);
    expect(summarize(p, NOW + DAY).dailyDone).toBe(false);
  });
});

describe("temalar ve başarımlar", () => {
  it("tema seviyeyle açılır; seçili tema özetlenir; başarım ilerlemesi hedefle sınırlı", () => {
    const fresh = summarize(EMPTY_PROGRESS, NOW);
    expect(fresh.themes.map((t) => [t.id, t.unlocked, t.selected])).toEqual([["classic", true, true], ["sea", false, false], ["forest", false, false], ["night", false, false]]);
    const rich: Progress = { ...EMPTY_PROGRESS, xp: 300, theme: "sea", totals: { ...EMPTY_PROGRESS.totals, words: 9999 }, claimed: ["ach:words-10"] };
    const s = summarize(rich, NOW);
    expect(s.level).toBe(3);
    expect(s.theme).toBe("sea");
    expect(s.themes.find((t) => t.id === "sea")).toMatchObject({ unlocked: true, selected: true });
    const words10 = s.achievements.find((a) => a.id === "ach:words-10")!;
    expect(words10).toMatchObject({ value: 10, earned: true });
    expect(s.achievements.find((a) => a.id === "ach:words-500")).toMatchObject({ value: 500, earned: false });
  });
});
