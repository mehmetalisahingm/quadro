import { greedyPolicy, naivePieceSource, playGame, summarize, type PieceSource } from "@quadro/words-engine";
import { describe, expect, it } from "vitest";

import { GAME_DICTIONARY, GAME_SOURCE, GAME_WORDS } from "./dictionary";

/** Oyundaki sözlük ve üreticiyle, aynı tohumlarda açgözlü bot (#206 kabul ölçümü). */
const run = (source: PieceSource) =>
  summarize(Array.from({ length: 80 }, (_, i) => playGame({ seed: 500 + i, policy: greedyPolicy, dictionary: GAME_DICTIONARY, source, maxMoves: 200 })));

describe("parça üreticisi", () => {
  it("sözlük kelimeleri yüklenir; KANAL gibi yaygın kelimeler içinde", () => {
    expect(GAME_WORDS.length).toBeGreaterThan(500);
    expect(GAME_DICTIONARY.has("KANAL")).toBe(true);
  });

  it("kelime üreticisi rastgele harflere göre çok daha fazla kelime kurdurur ve oyunu uzatır", () => {
    const naive = run(naivePieceSource);
    const smart = run(GAME_SOURCE);
    // Zorluk ayarıyla (GENERATOR_OPTIONS) üretici bilerek biraz rastgele; kısa kelimeler rastgele harfle de
    // kurulabildiği için fark eskisinden küçük. Yine de belirgin şekilde daha çok kelime ve daha uzun oyun.
    expect(smart.wordsPerMove).toBeGreaterThan(naive.wordsPerMove * 1.4);
    expect(smart.moves.mean).toBeGreaterThan(naive.moves.mean * 1.5);
    expect(smart.earlyGameOverRate).toBeLessThanOrEqual(naive.earlyGameOverRate);
  }, 120_000);
});
