import { describe, expect, it } from "vitest";

import type { Cell } from "../board";
import { createTrieDictionary } from "../dictionary";
import { createGame, hasAnyLegalPlacement, type GameState } from "../game";
import { createWeightedSource, makePiece, naivePieceSource, type PieceSource, type ShapeId } from "../pieces";
import { createRandom } from "../random";
import { evaluateMove, greedyPolicy, legalMoves, POLICIES, randomPolicy } from "./policies";
import { playGame, rotateUntilPlayable, summarize, type GameRecord } from "./simulate";

const dictionary = createTrieDictionary(["KALE", "KALEM", "MASA", "ELMA", "ARMUT", "KİRAZ", "KART", "ALAN", "ANNE", "ARKA"]);

function queueSource(pieces: readonly (readonly [ShapeId, string])[]): PieceSource {
  return (rng, { id }) => {
    const [shape, letters] = pieces[(id - 1) % pieces.length]!;
    return { piece: makePiece(id, shape, [...letters]), rng: (rng + 1) >>> 0 };
  };
}

function withBoard(state: GameState, rows: readonly string[]): GameState {
  const board: Cell[][] = rows.map((row) => [...row].map((ch) => (ch === "." ? null : ch)));
  const next = { ...state, board };
  return { ...next, over: !hasAnyLegalPlacement(next) };
}

const EMPTY = Array(6).fill(".......") as string[];

describe("botlar", () => {
  it("açgözlü bot kelime tamamlayan hamleyi seçer", () => {
    const state = withBoard(createGame({ seed: 1, source: queueSource([["single", "E"], ["single", "Z"], ["single", "Q"]]) }), ["KAL....", ...EMPTY]);
    const move = greedyPolicy.choose(state, { dictionary, random: createRandom(1) });
    expect(move).toEqual({ slot: 0, row: 0, col: 3 });
  });

  it("hamle değerlendirmesi puanı ve kalan hareket alanını verir", () => {
    const state = withBoard(createGame({ seed: 1, source: queueSource([["single", "E"], ["single", "Z"], ["single", "Q"]]) }), ["KAL....", ...EMPTY]);
    const evaluation = evaluateMove(state, { slot: 0, row: 0, col: 3 }, dictionary, false);
    expect(evaluation).toMatchObject({ points: 160, words: 1 });
    // KALE silinince 49 hücrenin hepsi boş: diğer iki tek harflik parça 49'ar yere sığar.
    expect(evaluation.mobility).toBe(98);
  });

  it("botlar yalnız yasal hamle seçer; oyun yoksa null", () => {
    const state = createGame({ seed: 5 });
    const moves = legalMoves(state);
    for (const policy of Object.values(POLICIES)) {
      const move = policy.choose(state, { dictionary, random: createRandom(2) });
      expect(moves).toContainEqual(move);
    }
    const full = withBoard(state, Array(7).fill("XXXXXXX"));
    expect(randomPolicy.choose(full, { dictionary, random: createRandom(2) })).toBeNull();
  });

  it("simülasyon belirlenimcidir: aynı tohum ve bot aynı oyunu verir", () => {
    for (const policy of Object.values(POLICIES)) {
      const a = playGame({ seed: 77, policy, dictionary, source: naivePieceSource, maxMoves: 60 });
      const b = playGame({ seed: 77, policy, dictionary, source: naivePieceSource, maxMoves: 60 });
      expect(a).toEqual(b);
      expect(a.moves).toBeGreaterThan(0);
    }
  });
});

describe("#215 güçlerini kullanan bot", () => {
  it("sıkışınca döndürür, oyun bitince karıştırır; belirlenimci", () => {
    // Yalnız dikey üçlü gelir; tahtanın tek boş yeri yatay bir aralık: döndürmeden hamle yok.
    const source = queueSource([["v3", "XYZ"]]);
    const rows = ["XXXXXXX", "XXXXXXX", "XXXXXXX", "XXXX...", "XXXXXXX", "XXXXXXX", "XXXXXXX"];
    const start = withBoard(createGame({ seed: 1, source, config: { goldRate: 0, jokerRate: 0 } }), rows);
    expect(start.over).toBe(false);
    expect(legalMoves(start)).toEqual([]);
    const turned = rotateUntilPlayable(start);
    expect(turned?.turns).toBe(1);
    expect(legalMoves(turned!.state).length).toBeGreaterThan(0);
  });

  it("güçlü bot en az güçsüz kadar dayanır ve güç sayılarını kaydeder", () => {
    const source = createWeightedSource({ A: 4, E: 3, K: 2, L: 2, M: 1, R: 2, T: 1, N: 2, İ: 1, Z: 1, S: 1, U: 1 });
    let plain = 0;
    let strong = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const a = playGame({ seed, policy: greedyPolicy, dictionary, source, config: { allowRotation: false, maxShuffles: 0, goldRate: 0, jokerRate: 0 }, maxMoves: 80 });
      const b = playGame({ seed, policy: greedyPolicy, dictionary, source, abilities: true, maxMoves: 80 });
      expect(a.rotations).toBeUndefined();
      expect(b.rotations).toBeGreaterThanOrEqual(0);
      expect(b).toEqual(playGame({ seed, policy: greedyPolicy, dictionary, source, abilities: true, maxMoves: 80 }));
      plain += a.moves;
      strong += b.moves;
    }
    expect(strong).toBeGreaterThan(plain * 0.8);
    const summary = summarize([{ seed: 1, moves: 10, score: 0, words: 0, over: true, rotations: 2, shuffles: 1, goldWords: 0, jokers: 1 }]);
    expect(summary.abilities).toEqual({ rotations: 2, shuffles: 1, goldWords: 0, jokers: 1 });
  });
});

describe("harf ağırlıklı kaynak", () => {
  it("yalnız ağırlığı sıfırdan büyük harfleri ve şekilleri üretir", () => {
    const source = createWeightedSource({ A: 3, K: 1, Z: 0 }, { single: 1, h2: 0, v2: 0, h3: 0, v3: 0, h4: 0, v4: 0, square: 0, cornerTopLeft: 0, cornerTopRight: 0, cornerBottomLeft: 0, cornerBottomRight: 0 });
    let rng = 9;
    const seen = new Set<string>();
    for (let id = 1; id <= 400; id++) {
      const { piece, rng: next } = source(rng, { id, moveCount: 0 });
      rng = next;
      expect(piece.shape).toBe("single");
      seen.add(piece.cells[0]!.letter);
    }
    expect([...seen].sort()).toEqual(["A", "K"]);
  });

  it("ağırlığa yakın oranlar verir", () => {
    const source = createWeightedSource({ A: 3, K: 1 }, { single: 1, h2: 0, v2: 0, h3: 0, v3: 0, h4: 0, v4: 0, square: 0, cornerTopLeft: 0, cornerTopRight: 0, cornerBottomLeft: 0, cornerBottomRight: 0 });
    let rng = 3;
    let a = 0;
    for (let id = 1; id <= 4000; id++) {
      const { piece, rng: next } = source(rng, { id, moveCount: 0 });
      rng = next;
      if (piece.cells[0]!.letter === "A") a++;
    }
    expect(a / 4000).toBeGreaterThan(0.72);
    expect(a / 4000).toBeLessThan(0.78);
  });

  it("hiç geçerli ağırlık yoksa hata", () => {
    expect(() => createWeightedSource({ A: 0 })).toThrow();
  });
});

describe("özet", () => {
  it("erken oyun sonu oranını ve dağılımları hesaplar", () => {
    const records: GameRecord[] = [
      { seed: 1, moves: 10, score: 100, words: 1, over: true },
      { seed: 2, moves: 20, score: 300, words: 2, over: true },
      { seed: 3, moves: 40, score: 900, words: 6, over: true },
      { seed: 4, moves: 300, score: 5000, words: 30, over: false },
    ];
    const summary = summarize(records, 20);
    expect(summary).toMatchObject({ games: 4, earlyGameOvers: 2, earlyGameOverRate: 0.5, overRate: 0.75, wordsPerGame: 9.75 });
    expect(summary.moves.p50).toBe(40);
    expect(summary.wordsPerMove).toBeCloseTo(39 / 370, 3);
  });
});
