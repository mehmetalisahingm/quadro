import { describe, expect, it } from "vitest";

import type { Cell } from "./board";
import { createGame, hasAnyLegalPlacement, rotate, type GameState } from "./game";
import { makePiece, rotatePiece, SHAPE_IDS, SHAPES, type PieceSource, type ShapeId } from "./pieces";
import { replay } from "./replay";
import type { Dictionary } from "./words";

const letters = (p: { cells: readonly { letter: string }[] }) => p.cells.map((c) => c.letter).join("");
const none: Dictionary = { has: () => false };
function queue(pieces: readonly (readonly [ShapeId, string])[]): PieceSource {
  return (rng, { id }) => {
    const [shape, l] = pieces[(id - 1) % pieces.length]!;
    return { piece: makePiece(id, shape, [...l]), rng: (rng + 1) >>> 0 };
  };
}

describe("parça döndürme", () => {
  it("yatay → dikey; harfler sırasını korur", () => {
    const h = makePiece(1, "h3", ["K", "A", "R"]);
    const v = rotatePiece(h);
    expect(v.shape).toBe("v3");
    expect(letters(v)).toBe("KAR");
    // Dikeyi yataya çevirince saat yönünde dönüş harfleri ters okutur (aşağıdan yukarı → soldan sağa).
    expect(letters(rotatePiece(v))).toBe("RAK");
  });

  it("köşeli parça dört yönde döner; dört dönüş başa getirir; kimlik korunur", () => {
    const p = makePiece(7, "cornerTopLeft", ["A", "B", "C"]);
    const seen = new Set<string>();
    let q = p;
    for (let i = 0; i < 4; i++) {
      seen.add(q.shape);
      q = rotatePiece(q);
    }
    expect(seen).toEqual(new Set(["cornerTopLeft", "cornerTopRight", "cornerBottomRight", "cornerBottomLeft"]));
    expect(q).toEqual(p);
    expect(q.id).toBe(7);
  });

  it("her şekil döner ve bilinen bir şekle eşlenir", () => {
    for (const shape of SHAPE_IDS) {
      const piece = makePiece(1, shape, SHAPES[shape].map((_, i) => "ABCD"[i]!));
      let q = piece;
      for (let i = 0; i < 4; i++) q = rotatePiece(q);
      expect(q).toEqual(piece);
    }
  });

  it("döndürme hamle sayılmaz; replay döndürmeyi yeniden üretir", () => {
    const source = queue([["h3", "KAR"], ["single", "X"], ["single", "Y"]]);
    const s = createGame({ seed: 1, source });
    const out = rotate(s, 0);
    if (!out.ok) throw new Error(out.reason);
    expect(out.state.tray[0]!.shape).toBe("v3");
    expect(out.state.moveCount).toBe(0);
    expect(out.state.rng).toBe(s.rng);
    const r = replay({ version: s.version, seed: 1, config: s.config, moves: [{ rotate: 0 }, { slot: 0, row: 0, col: 0 }] }, none, source);
    expect(r.ok && r.state.board.map((row) => row[0]).slice(0, 3)).toEqual(["K", "A", "R"]);
    expect(rotate(s, 9)).toEqual({ ok: false, reason: "bad-slot" });
  });

  it("döndürülünce sığan parça oyunu bitirmez; kapalıysa biter", () => {
    // 7×7 tahta: yalnız 0. sütun boş. Yatay h3 sığmaz, dikey v3 sığar.
    const rows = Array.from({ length: 7 }, () => ".XXXXXX");
    const source = queue([["h3", "KAR"]]);
    const base = createGame({ seed: 1, source });
    const board = rows.map((r) => [...r].map((c): Cell => (c === "." ? null : c)));
    const on: GameState = { ...base, board };
    expect(hasAnyLegalPlacement(on)).toBe(true);
    const off: GameState = { ...on, config: { ...on.config, allowRotation: false } };
    expect(hasAnyLegalPlacement(off)).toBe(false);
    expect(rotate(off, 0)).toEqual({ ok: false, reason: "disabled" });
  });
});
