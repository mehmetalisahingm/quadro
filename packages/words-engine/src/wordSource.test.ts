import { describe, expect, it } from "vitest";

import { createTrieDictionary } from "./dictionary";
import { createGame } from "./game";
import { makePiece, naivePieceSource, SHAPES } from "./pieces";
import { greedyPolicy } from "./sim/policies";
import { playGame, summarize } from "./sim/simulate";
import { createWordSource } from "./wordSource";

const WORDS = ["KANAL", "KALEM", "MASA", "ELMA", "DERS", "KİRAZ", "ARMUT", "ANNE", "KAPI", "OKUL"];
const board = (rows: readonly string[]) => rows.map((row) => [...row].map((ch) => (ch === "." ? null : ch)));
const EMPTY = Array(6).fill(".......") as string[];
const letters = (p: { cells: readonly { letter: string }[] }) => p.cells.map((c) => c.letter).join("");

describe("kelime üreticisi", () => {
  it("belirlenimci: aynı rng ve bağlam aynı parçayı verir", () => {
    const source = createWordSource(WORDS);
    const ctx = { id: 1, moveCount: 0, board: board(["KANA...", ...EMPTY]), tray: [], minWordLength: 3 };
    expect(source(123, ctx)).toEqual(source(123, ctx));
  });

  it("tahtadaki KANA'yı tamamlayan L'yi verir; sondan eksik DERS için D'yi verir", () => {
    const source = createWordSource(WORDS, { completeRate: 1 });
    const kana = source(7, { id: 1, moveCount: 1, board: board(["KANA...", ...EMPTY]), minWordLength: 3 });
    expect(letters(kana.piece)).toBe("L");
    const ers = source(7, { id: 1, moveCount: 1, board: board([".ERS...", ...EMPTY]), minWordLength: 3 });
    expect(letters(ers.piece)).toBe("D");
  });

  it("dikey yarım kelimeye dikey parça verir", () => {
    const source = createWordSource(WORDS, { completeRate: 1 });
    // Sağ kenarda: yatay tamamlama için yer yok, yalnız dikey OKUL kalır.
    const rows = ["......O", "......K", ".......", ".......", ".......", ".......", "......."];
    const drawn = source(3, { id: 1, moveCount: 1, board: board(rows), minWordLength: 3 });
    expect(letters(drawn.piece)).toBe("UL");
    expect(drawn.piece.shape).toBe("v2");
  });

  it("dolu hücreye taşan tamamlama önermez", () => {
    const source = createWordSource(WORDS, { completeRate: 1 });
    // KANA'dan sonra tek boş hücre var ama ardından harf geliyor: KANAL + X yapışırdı.
    const drawn = source(5, { id: 1, moveCount: 1, board: board(["KANA.X.", ...EMPTY]), minWordLength: 3 });
    expect(letters(drawn.piece)).not.toBe("L");
  });

  it("kesit parçalar bir kelimenin başı ya da sonudur; ortadan kesilmez, tam kelime olmaz", () => {
    const source = createWordSource(WORDS, { bentRate: 0 });
    let rng = 1;
    for (let id = 1; id <= 200; id++) {
      const drawn = source(rng, { id, moveCount: 0, minWordLength: 3 });
      rng = drawn.rng;
      const text = letters(drawn.piece);
      expect(drawn.piece.cells).toHaveLength(SHAPES[drawn.piece.shape].length);
      expect(WORDS.some((w) => w.startsWith(text) || w.endsWith(text))).toBe(true);
      expect(WORDS.includes(text)).toBe(false);
    }
  });

  it("tepsideki parçanın devamını verir: KAR → DEŞ, DEŞ → KAR", () => {
    const source = createWordSource(["KARDEŞ", "MASA"], { completeRate: 0, partnerRate: 1 });
    const kar = source(11, { id: 2, moveCount: 1, tray: [makePiece(1, "h3", ["K", "A", "R"])], minWordLength: 3 });
    expect(letters(kar.piece)).toBe("DEŞ");
    expect(kar.piece.shape).toBe("h3");
    const des = source(11, { id: 2, moveCount: 1, tray: [makePiece(1, "v3", ["D", "E", "Ş"])], minWordLength: 3 });
    expect(letters(des.piece)).toBe("KAR");
    expect(des.piece.shape).toBe("v3");
  });

  it("randomRate 1: hep rastgele harfli parça; 0: hep kelime parçası", () => {
    const random = createWordSource(["KARDEŞ"], { completeRate: 0, partnerRate: 0, randomRate: 1 });
    let rng = 3;
    let nonWord = 0;
    for (let id = 1; id <= 50; id++) {
      const d = random(rng, { id, moveCount: 0, minWordLength: 3 });
      rng = d.rng;
      const text = letters(d.piece);
      if (!("KARDEŞ".startsWith(text) || "KARDEŞ".endsWith(text))) nonWord++;
    }
    expect(nonWord).toBeGreaterThan(30);
  });

  it("motorla oynanabilir: oyun başlar ve tepsi dolar", () => {
    const state = createGame({ seed: 9, source: createWordSource(WORDS) });
    expect(state.tray).toHaveLength(3);
    expect(state.over).toBe(false);
  });
});

describe("simülasyon", () => {
  // Gerçek sözlükle ölçüm mobil uygulamanın testinde (apps/mobile); burada küçük listeyle temel karşılaştırma.
  const list = [...WORDS, "KALE", "ALAN", "ARKA", "KART", "SARI", "MAVİ", "EKMEK", "LİMON", "DENİZ", "KEDİ", "KUŞ", "ARI"];
  const dictionary = createTrieDictionary(list);
  const run = (source: Parameters<typeof playGame>[0]["source"]) =>
    summarize(Array.from({ length: 40 }, (_, i) => playGame({ seed: 1000 + i, policy: greedyPolicy, dictionary, source, maxMoves: 150 })));

  it("açgözlü bot aynı tohumlarla kelime üreticisinde çok daha fazla kelime kurar", () => {
    const naive = run(naivePieceSource);
    const smart = run(createWordSource(list));
    expect(smart.wordsPerMove).toBeGreaterThan(naive.wordsPerMove * 3);
    expect(smart.moves.mean).toBeGreaterThan(naive.moves.mean);
  }, 60_000);
});
