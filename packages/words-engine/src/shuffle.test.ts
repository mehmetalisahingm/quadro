import { describe, expect, it } from "vitest";

import type { Cell } from "./board";
import { applyMove, createGame, shuffle, type GameState } from "./game";
import { makePiece, type PieceSource, type ShapeId } from "./pieces";
import { parseState, replay, serializeState } from "./replay";
import type { Dictionary } from "./words";

const dict = (...words: string[]): Dictionary => ({ has: (w) => words.includes(w) });
function queue(pieces: readonly (readonly [ShapeId, string])[]): PieceSource {
  return (rng, { id }) => {
    const [shape, letters] = pieces[(id - 1) % pieces.length]!;
    return { piece: makePiece(id, shape, [...letters]), rng: (rng + 1) >>> 0 };
  };
}
const withBoard = (s: GameState, rows: readonly string[]): GameState => ({ ...s, board: rows.map((r) => [...r].map((c): Cell => (c === "." ? null : c))) });
const E = Array(6).fill(".......") as string[];

describe("karıştırma gücü", () => {
  it("6+ harfli kelime bir hak kazandırır; kısa kelime kazandırmaz", () => {
    const source = queue([["single", "R"], ["single", "X"], ["single", "Y"]]);
    // Sözlük yalnız testin kelimelerini tanır; KİTAPL + R yedi harfli bir "kelime" yapar.
    const s1 = withBoard(createGame({ seed: 1, source }), ["KİTAPL.", ...E]);
    const a = applyMove(s1, { slot: 0, row: 0, col: 6 }, dict("KİTAPLR"), source);
    expect(a.ok && a.result.words.map((w) => w.word)).toEqual(["KİTAPLR"]);
    expect(a.ok && a.state.shuffles).toBe(1);
    const s2 = withBoard(createGame({ seed: 1, source }), ["KA.....", ...E]);
    const b = applyMove(s2, { slot: 0, row: 0, col: 2 }, dict("KAR"), source);
    expect(b.ok && b.result.words.length).toBe(1);
    expect(b.ok && b.state.shuffles).toBe(0);
  });

  it("hak en çok 3 birikir", () => {
    const source = queue([["single", "R"]]);
    const s = { ...withBoard(createGame({ seed: 1, source }), ["KİTAPL.", ...E]), shuffles: 3 };
    const a = applyMove(s, { slot: 0, row: 0, col: 6 }, dict("KİTAPLR"), source);
    expect(a.ok && a.state.shuffles).toBe(3);
  });

  it("karıştırma bütün tepsiyi yeniler; tahta, skor ve hamle sayısı değişmez; destekli olmaz", () => {
    const source = queue([["single", "A"], ["single", "B"], ["single", "C"], ["h2", "DE"], ["h2", "FG"], ["h2", "HI"]]);
    const s = { ...createGame({ seed: 1, source }), shuffles: 1 };
    const out = shuffle(s, source);
    if (!out.ok) throw new Error(out.reason);
    expect(out.state.tray.map((p) => p.cells.map((c) => c.letter).join(""))).toEqual(["DE", "FG", "HI"]);
    expect(out.state.shuffles).toBe(0);
    expect(out.state.moveCount).toBe(s.moveCount);
    expect(out.state.score).toBe(s.score);
    expect(out.state.assisted).toBe(false);
    expect(shuffle(out.state, source)).toEqual({ ok: false, reason: "no-shuffle" });
  });

  it("replay karıştırmayı yeniden üretir; hak yokken karıştırma reddedilir", () => {
    const source = queue([["single", "R"], ["single", "X"], ["single", "Y"], ["single", "Z"]]);
    const start = createGame({ seed: 5, source });
    const ok = replay({ version: start.version, seed: 5, config: start.config, moves: [{ shuffle: true }] }, dict(), source);
    expect(ok).toEqual({ ok: false, reason: "illegal-shuffle", moveIndex: 0 });
  });

  it("eski kayıt (alan yok) açılır; sınır dışı hak sayısı reddedilir", () => {
    const s = createGame({ seed: 2 });
    const { shuffles: _ignored, ...old } = { ...s, shuffles: 0 };
    expect(parseState(JSON.stringify(old))).not.toBeNull();
    expect(parseState(serializeState({ ...s, shuffles: 2 }))?.shuffles).toBe(2);
    expect(parseState(serializeState({ ...s, shuffles: 9 }))).toBeNull();
    expect(parseState(JSON.stringify({ ...s, shuffles: -1 }))).toBeNull();
  });
});
