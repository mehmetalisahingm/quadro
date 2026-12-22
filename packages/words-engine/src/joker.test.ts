import { describe, expect, it } from "vitest";

import type { Cell } from "./board";
import { applyMove, createGame, type GameState } from "./game";
import { isJokerPiece, JOKER, makePiece, type PieceSource } from "./pieces";
import { parseState, replay, serializeState } from "./replay";
import { legalMoves } from "./sim/policies";
import type { Dictionary } from "./words";

const dict = (...words: string[]): Dictionary => ({ has: (w) => words.includes(w) });
const jokerFirst: PieceSource = (rng, { id }) => ({ piece: makePiece(id, "single", [id === 1 ? JOKER : "X"]), rng: (rng + 1) >>> 0 });
const E = Array(6).fill(".......") as string[];
const withBoard = (s: GameState, rows: readonly string[]): GameState => ({ ...s, board: rows.map((r) => [...r].map((c): Cell => (c === "." ? null : c))) });

describe("joker taşı", () => {
  it("harf seçilmeden konamaz; seçilen harf tahtaya yazılır ve kelime kurar", () => {
    const s = withBoard(createGame({ seed: 1, source: jokerFirst, config: { jokerRate: 0, goldRate: 0 } }), ["KAL....", ...E]);
    expect(isJokerPiece(s.tray[0]!)).toBe(true);
    expect(applyMove(s, { slot: 0, row: 0, col: 3 }, dict("KALE"), jokerFirst)).toEqual({ ok: false, reason: "joker-letter" });
    expect(applyMove(s, { slot: 0, row: 0, col: 3, letter: "Q" }, dict("KALE"), jokerFirst)).toEqual({ ok: false, reason: "joker-letter" });
    expect(applyMove(s, { slot: 0, row: 0, col: 3, letter: "EE" }, dict("KALE"), jokerFirst)).toEqual({ ok: false, reason: "joker-letter" });
    const out = applyMove(s, { slot: 0, row: 0, col: 3, letter: "E" }, dict("KALE"), jokerFirst);
    expect(out.ok && out.result.words.map((w) => w.word)).toEqual(["KALE"]);
    const placedOnly = applyMove(s, { slot: 0, row: 4, col: 4, letter: "Ş" }, dict(), jokerFirst);
    expect(placedOnly.ok && placedOnly.state.board[4]![4]).toBe("Ş");
  });

  it("joker olmayan parçaya harf verilemez", () => {
    const s = createGame({ seed: 1, source: jokerFirst, config: { jokerRate: 0 } });
    expect(applyMove(s, { slot: 1, row: 0, col: 0, letter: "A" }, dict(), jokerFirst)).toEqual({ ok: false, reason: "bad-letter" });
  });

  it("botlar joker için her harfi ayrı hamle sayar; replay seçilen harfi yeniden üretir", () => {
    const s = createGame({ seed: 1, source: jokerFirst, config: { jokerRate: 0, goldRate: 0 } });
    const jokerMoves = legalMoves(s).filter((m) => m.slot === 0);
    expect(jokerMoves.length).toBe(49 * 29);
    const r = replay({ version: s.version, seed: 1, config: s.config, moves: [{ slot: 0, row: 2, col: 2, letter: "Ç" }] }, dict(), jokerFirst);
    expect(r.ok && r.state.board[2]![2]).toBe("Ç");
  });

  it("varsayılan ayarda jokerler nadir (~%2); kayıt tahtada '*' kabul etmez", () => {
    let jokers = 0;
    let total = 0;
    for (let seed = 1; seed <= 600; seed++) {
      for (const p of createGame({ seed }).tray) {
        total++;
        if (isJokerPiece(p)) jokers++;
      }
    }
    expect(jokers).toBeGreaterThan(0);
    expect(jokers / total).toBeLessThan(0.05);
    const s = withBoard(createGame({ seed: 2 }), ["*......", ...E]);
    expect(parseState(serializeState(s))).toBeNull();
  });
});
