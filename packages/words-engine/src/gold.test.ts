import { describe, expect, it } from "vitest";

import type { Cell } from "./board";
import { applyMove, createGame, type GameState } from "./game";
import { makePiece, rotatePiece, type PieceSource, type ShapeId } from "./pieces";
import { parseState, serializeState } from "./replay";
import type { Dictionary } from "./words";

const dict = (...words: string[]): Dictionary => ({ has: (w) => words.includes(w) });
function queue(pieces: readonly (readonly [ShapeId, string])[]): PieceSource {
  return (rng, { id }) => {
    const [shape, l] = pieces[(id - 1) % pieces.length]!;
    return { piece: makePiece(id, shape, [...l]), rng: (rng + 1) >>> 0 };
  };
}
const E = Array(6).fill(".......") as string[];
const withBoard = (s: GameState, rows: readonly string[], gold: readonly string[] = []): GameState => ({
  ...s,
  board: rows.map((r) => [...r].map((c): Cell => (c === "." ? null : c))),
  gold,
});

describe("altın harf", () => {
  it("altın harf içeren kelime çift puan alır ve altın harf silinir", () => {
    const source = queue([["single", "E"], ["single", "X"], ["single", "Y"]]);
    const s = withBoard(createGame({ seed: 1, source, config: { goldRate: 0 } }), ["KAL....", ...E], ["0:1"]);
    const out = applyMove(s, { slot: 0, row: 0, col: 3 }, dict("KALE"), source);
    if (!out.ok) throw new Error(out.reason);
    // KALE: 10 × 4² = 160, altınla 320.
    expect(out.result.points).toBe(320);
    expect(out.result.words[0]!.gold).toBe(true);
    expect(out.state.gold).toEqual([]);
  });

  it("altın harfsiz kelime normal puan alır; silinmeyen altın harf tahtada kalır", () => {
    const source = queue([["single", "E"], ["single", "X"], ["single", "Y"]]);
    const s = withBoard(createGame({ seed: 1, source, config: { goldRate: 0 } }), ["KAL....", "...Z...", ...E.slice(1)], ["1:3"]);
    const out = applyMove(s, { slot: 0, row: 0, col: 3 }, dict("KALE"), source);
    if (!out.ok) throw new Error(out.reason);
    expect(out.result.points).toBe(160);
    expect(out.state.gold).toEqual(["1:3"]);
  });

  it("konulan parçanın altın hücresi tahtaya altın olarak geçer", () => {
    const goldE: PieceSource = (rng, { id }) => ({ piece: { ...makePiece(id, "single", ["E"]), cells: [{ dr: 0, dc: 0, letter: "E", gold: true }] }, rng: (rng + 1) >>> 0 });
    const s = withBoard(createGame({ seed: 1, source: goldE, config: { goldRate: 0 } }), ["KAL....", ...E]);
    const placedOnly = applyMove(s, { slot: 0, row: 3, col: 3 }, dict(), goldE);
    expect(placedOnly.ok && placedOnly.state.gold).toEqual(["3:3"]);
    const cleared = applyMove(s, { slot: 0, row: 0, col: 3 }, dict("KALE"), goldE);
    expect(cleared.ok && cleared.result.points).toBe(320);
  });

  it("çekilişlerin bir kısmı altın; oran yaklaşık goldRate; belirlenimci", () => {
    let gold = 0;
    let total = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const g = createGame({ seed });
      for (const p of g.tray) {
        total++;
        if (p.cells.some((c) => c.gold)) gold++;
      }
      expect(createGame({ seed })).toEqual(g);
    }
    expect(gold / total).toBeGreaterThan(0.05);
    expect(gold / total).toBeLessThan(0.16);
  });

  it("döndürme altın işaretini korur; kayıt altını doğrular", () => {
    const p = { ...makePiece(1, "h2", ["A", "B"]), cells: [{ dr: 0, dc: 0, letter: "A" }, { dr: 0, dc: 1, letter: "B", gold: true as const }] };
    expect(rotatePiece(p).cells.filter((c) => c.gold).map((c) => c.letter)).toEqual(["B"]);
    const s = withBoard(createGame({ seed: 3 }), ["K......", ...E], ["0:0"]);
    expect(parseState(serializeState(s))?.gold).toEqual(["0:0"]);
    expect(parseState(serializeState({ ...s, gold: ["0:1"] }))).toBeNull(); // boş hücrede altın olamaz
    expect(parseState(serializeState({ ...s, gold: ["x"] }))).toBeNull();
  });
});
