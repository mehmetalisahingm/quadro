import { describe, expect, it } from "vitest";

import type { Cell } from "./board";
import { applyMove, createGame, hasAnyLegalPlacement, legalPlacements, rescue, type GameState } from "./game";
import { makePiece, type PieceSource, type ShapeId } from "./pieces";
import { parseState, replay, serializeState, type ReplayAction } from "./replay";
import type { Dictionary } from "./words";

const none: Dictionary = { has: () => false };

function queueSource(pieces: readonly (readonly [ShapeId, string])[]): PieceSource {
  return (rng, { id }) => {
    const [shape, letters] = pieces[(id - 1) % pieces.length]!;
    return { piece: makePiece(id, shape, [...letters]), rng: (rng + 1) >>> 0 };
  };
}

/** Verilen tahta ve tepsiyle bitmiş (ya da bitmemiş) bir oyun. */
function stateWith(rows: readonly string[], pieces: readonly (readonly [ShapeId, string])[]): GameState {
  const base = createGame({ seed: 1, source: queueSource(pieces) });
  const board: Cell[][] = rows.map((row) => [...row].map((ch) => (ch === "." ? null : ch)));
  const state = { ...base, board };
  return { ...state, over: !hasAnyLegalPlacement(state) };
}

const FULL = "XXXXXXX";

describe("kurtarma", () => {
  it("yalnız oyun bittiğinde çalışır", () => {
    expect(rescue(createGame({ seed: 3 }))).toEqual({ ok: false, reason: "not-over" });
  });

  it("parçanın sığması için en az hücreyi siler; puan değişmez, skor destekli olur", () => {
    // Tek boş hücre (6,6); tepside 2 hücrelik yatay parçalar: en az 1 hücre silinmeli.
    const rows = [FULL, FULL, FULL, FULL, FULL, FULL, "XXXXXX."];
    const over = { ...stateWith(rows, [["h2", "AB"], ["h2", "CD"], ["h2", "EF"]]), score: 777 };
    expect(over.over).toBe(true);
    const outcome = rescue(over);
    if (!outcome.ok) throw new Error(outcome.reason);
    expect(outcome.cleared).toEqual([{ row: 6, col: 5 }]);
    expect(outcome.slot).toBe(0);
    expect(outcome.at).toEqual({ row: 6, col: 5 });
    expect(outcome.state.score).toBe(777);
    expect(outcome.state).toMatchObject({ over: false, rescueUsed: true, assisted: true });
    expect(hasAnyLegalPlacement(outcome.state)).toBe(true);
  });

  it("en ucuz parçayı seçer: tek harflik parça varsa yalnız 1 hücre silinir", () => {
    const rows = [FULL, FULL, FULL, FULL, FULL, FULL, FULL];
    const over = stateWith(rows, [["square", "ABCD"], ["single", "E"], ["h4", "FGHI"]]);
    const outcome = rescue(over);
    if (!outcome.ok) throw new Error(outcome.reason);
    expect(outcome.cleared).toHaveLength(1);
    expect(outcome.slot).toBe(1);
    expect(outcome.at).toEqual({ row: 0, col: 0 });
  });

  it("eşitlikte yuva, sonra satır, sonra sütun önceliği (belirlenimci)", () => {
    // İki boşluk: (0,6) ve (6,0). Dikey 2'lik parça her birine 1 silmeyle sığar; önce satır 0.
    const rows = ["XXXXXX.", FULL, FULL, FULL, FULL, FULL, ".XXXXXX"];
    const over = stateWith(rows, [["v2", "AB"], ["v2", "CD"], ["v2", "EF"]]);
    const first = rescue(over);
    const second = rescue(over);
    if (!first.ok) throw new Error(first.reason);
    expect(first.cleared).toEqual([{ row: 1, col: 6 }]);
    expect(first.at).toEqual({ row: 0, col: 6 });
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it("oyun başına bir kez", () => {
    const rows = [FULL, FULL, FULL, FULL, FULL, FULL, FULL];
    const source = queueSource([["single", "A"], ["single", "B"], ["single", "C"]]);
    const over = stateWith(rows, [["single", "A"], ["single", "B"], ["single", "C"]]);
    const rescued = rescue(over);
    if (!rescued.ok) throw new Error(rescued.reason);
    const placed = applyMove(rescued.state, { slot: rescued.slot, row: rescued.at.row, col: rescued.at.col }, none, source);
    if (!placed.ok) throw new Error(placed.reason);
    expect(placed.state.over).toBe(true);
    expect(rescue(placed.state)).toEqual({ ok: false, reason: "already-used" });
  });

  it("replay kurtarmayı da yeniden üretir; yersiz kurtarma reddedilir", () => {
    // İlk yasal hamleyi oynayarak oyunu sonuna kadar götür.
    let state = createGame({ seed: 21 });
    const actions: ReplayAction[] = [];
    while (!state.over) {
      const slot = state.tray.findIndex((_, s) => legalPlacements(state, s).length > 0);
      const spot = legalPlacements(state, slot)[0]!;
      const outcome = applyMove(state, { slot, ...spot }, none);
      if (!outcome.ok) throw new Error(outcome.reason);
      actions.push({ slot, ...spot });
      state = outcome.state;
    }
    const rescued = rescue(state);
    if (!rescued.ok) throw new Error(rescued.reason);
    actions.push({ rescue: true });
    const log = { version: state.version, seed: 21, config: state.config, moves: actions };
    const replayed = replay(log, none);
    expect(replayed.ok && serializeState(replayed.state)).toBe(serializeState(rescued.state));
    expect(replay({ ...log, moves: [{ rescue: true }] }, none)).toEqual({ ok: false, reason: "illegal-rescue", moveIndex: 0 });
  });

  it("kayıt: yeni alanlar doğrulanır; kurtarmasız destekli skor reddedilir", () => {
    const raw = serializeState(createGame({ seed: 4 }));
    expect(parseState(raw)).not.toBeNull();
    const tamper = (fn: (s: Record<string, unknown>) => void) => {
      const copy = JSON.parse(raw) as Record<string, unknown>;
      fn(copy);
      return parseState(JSON.stringify(copy));
    };
    expect(tamper((s) => { delete s.rescueUsed; })).toBeNull();
    expect(tamper((s) => { s.assisted = true; })).toBeNull();
    expect(tamper((s) => { s.version = "0.1.0"; })).toBeNull();
  });
});
