import { createWeightedSource, makePiece, SHAPES, TURKISH_LETTER_WEIGHTS, type Piece, type PieceSource, type ShapeId } from "./pieces";
import { randomStep } from "./random";

/**
 * Kelime tabanlı parça üreticisi (#206). Rastgele harf yerine sözlükteki gerçek kelimelerden parça keser
 * ve tahtadaki yarım kelimeleri tamamlayan parçalar verir; böylece oyuncunun önüne kurulabilir kelimeler gelir.
 *
 * Her çekilişte sırayla:
 * 1. **Tamamlama** (`completeRate` olasılıkla): tahtadaki dolu bir dizinin (yatay ya da dikey) bir kelimenin
 *    başı ya da sonu olduğu yerler aranır. Eksik kısım 1–4 harfse, gereken hücreler boşsa, o harflerden düz
 *    bir parça verilir: KANA + L, ya da _ERS → D.
 * 2. **Eş** (`partnerRate` olasılıkla): tepsideki düz bir parça bir kelimenin başı ya da sonuysa eksik kısmı
 *    verilir (KAR → DEŞ). Tepsideki parçalar birbirini tamamlar.
 * 3. **Rastgele** (`randomRate` olasılıkla): harfler Türkçe sıklığıyla seçilir; zorluk ayarıdır.
 * 4. **Kesit**: sözlükten bir kelime seçilir; parça kelimenin başı ya da sonudur. Ortadan kesilmez, kelimenin
 *    tamamı da olmaz (tam kelime konduğu anda kendiliğinden silinirdi).
 *
 * Saf ve belirlenimcidir: aynı (rng, bağlam) aynı parçayı verir. Sözlük üreticiye bir kez verilir; motor
 * sözlüğün içini bilmez.
 */
export type WordSourceOptions = {
  /** Tamamlama denemesi olasılığı (0–1). */
  readonly completeRate?: number;
  /** Köşeli ve kare şekillerin kesit içindeki payı (0–1). */
  readonly bentRate?: number;
  /** Tamamlama olmadığında tepsideki parçanın devamını verme olasılığı (0–1). */
  readonly partnerRate?: number;
  /**
   * Kesit yerine harfleri Türkçe sıklığıyla rastgele seçilmiş parça verme olasılığı (0–1). Zorluk ayarı:
   * büyük sözlükte kelime kesitleri oyunu fazla kolaylaştırır; biraz rastgelelik oyuncuyu düşündürür.
   */
  readonly randomRate?: number;
  /** Rastgele parçaların harf ağırlıkları (ör. derlenmiş sözlüğün letterFrequency alanı). */
  readonly letterWeights?: Readonly<Record<string, number>>;
};

type Line = { cells: { row: number; col: number }[]; vertical: boolean };

const STRAIGHT: Readonly<Record<number, { h: ShapeId; v: ShapeId }>> = {
  1: { h: "single", v: "single" },
  2: { h: "h2", v: "v2" },
  3: { h: "h3", v: "v3" },
  4: { h: "h4", v: "v4" },
};
const BENT: readonly ShapeId[] = ["cornerTopLeft", "cornerTopRight", "cornerBottomLeft", "cornerBottomRight", "square"];

function next(rng: number): { value: number; rng: number } {
  const step = randomStep(rng);
  return { value: step.value, rng: step.state };
}

function pick<T>(rng: number, items: readonly T[]): { item: T; rng: number } {
  const r = next(rng);
  return { item: items[Math.min(items.length - 1, Math.floor(r.value * items.length))]!, rng: r.rng };
}

/** Sıralı listede önekle başlayan kelimelerin aralığı (ikili arama). */
function prefixRange(sorted: readonly string[], prefix: string): [number, number] {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! < prefix) lo = mid + 1;
    else hi = mid;
  }
  let end = lo;
  while (end < sorted.length && sorted[end]!.startsWith(prefix)) end++;
  return [lo, end];
}

function lines(size: number): Line[] {
  const out: Line[] = [];
  for (let i = 0; i < size; i++) {
    out.push({ vertical: false, cells: Array.from({ length: size }, (_, j) => ({ row: i, col: j })) });
    out.push({ vertical: true, cells: Array.from({ length: size }, (_, j) => ({ row: j, col: i })) });
  }
  return out;
}

type Completion = { letters: string; vertical: boolean; total: number };

export function createWordSource(dictionaryWords: Iterable<string>, options: WordSourceOptions = {}): PieceSource {
  const words = [...new Set(dictionaryWords)].filter((w) => [...w].length >= 2).sort();
  if (words.length === 0) throw new RangeError("Kelime üreticisi için en az bir kelime gerekli.");
  // Sonla eşleşme için ters çevrilmiş kelimeler (harf dizisi olarak; İ, Ş gibi harfler tek kod noktası).
  const reversed = words.map((w) => [...w].reverse().join("")).sort();
  const completeRate = options.completeRate ?? 0.5;
  const bentRate = options.bentRate ?? 0.15;
  const partnerRate = options.partnerRate ?? 0.5;
  const randomRate = options.randomRate ?? 0;
  const randomSource = createWeightedSource(options.letterWeights ?? TURKISH_LETTER_WEIGHTS);

  function completions(board: readonly (readonly (string | null)[])[], minLength: number): Completion[] {
    const found: Completion[] = [];
    for (const line of lines(board.length)) {
      const letters = line.cells.map((p) => board[p.row]?.[p.col] ?? null);
      let i = 0;
      while (i < letters.length) {
        if (letters[i] === null) {
          i++;
          continue;
        }
        let j = i;
        while (j < letters.length && letters[j] !== null) j++;
        const run = letters.slice(i, j).join("");
        // Sona ekleme: run bir kelimenin başı, sonraki hücreler boş.
        const freeAfter = (() => {
          let k = j;
          while (k < letters.length && letters[k] === null) k++;
          return k - j;
        })();
        if (freeAfter > 0) {
          const [lo, hi] = prefixRange(words, run);
          for (let w = lo; w < hi && w < lo + 200; w++) {
            const rest = [...words[w]!].slice([...run].length);
            const fits = rest.length >= 1 && rest.length <= 4 && rest.length <= freeAfter && [...words[w]!].length >= minLength;
            // Eklenen harflerden sonraki hücre boş ya da kenar olmalı: kelime başka harfe yapışmasın.
            if (fits && (j + rest.length >= letters.length || letters[j + rest.length] === null)) {
              found.push({ letters: rest.join(""), vertical: line.vertical, total: [...words[w]!].length });
            }
          }
        }
        // Başa ekleme: run bir kelimenin sonu, önceki hücreler boş.
        const freeBefore = (() => {
          let k = i - 1;
          while (k >= 0 && letters[k] === null) k--;
          return i - 1 - k;
        })();
        if (freeBefore > 0) {
          const runReversed = [...run].reverse().join("");
          const [lo, hi] = prefixRange(reversed, runReversed);
          for (let w = lo; w < hi && w < lo + 200; w++) {
            const rest = [...reversed[w]!].slice([...run].length).reverse();
            const fits = rest.length >= 1 && rest.length <= 4 && rest.length <= freeBefore && [...reversed[w]!].length >= minLength;
            if (fits && (i - rest.length - 1 < 0 || letters[i - rest.length - 1] === null)) {
              found.push({ letters: rest.join(""), vertical: line.vertical, total: [...reversed[w]!].length });
            }
          }
        }
        i = j;
      }
    }
    return found;
  }

  const wordSet = new Set(words);
  /** Düz parça tek başına sözlükte bir kelimeyse konduğu anda silinir: böyle parça verilmez. */
  const selfClears = (piece: Piece, minLength: number) => {
    const straight = piece.cells.every((c) => c.dr === 0) || piece.cells.every((c) => c.dc === 0);
    const text = piece.cells.map((c) => c.letter).join("");
    return straight && piece.cells.length >= minLength && wordSet.has(text);
  };

  function fragment(rng: number, id: number, minLength: number): { piece: Piece; rng: number } {
    let state = rng;
    for (let attempt = 0; attempt < 6; attempt++) {
      const made = cut(state, id, minLength);
      state = made.rng;
      if (!selfClears(made.piece, minLength)) return made;
    }
    // Altı denemede uygun parça çıkmazsa (çok küçük sözlük) son kesit verilir; oyun takılmaz.
    return cut(state, id, minLength);
  }

  function cut(rng: number, id: number, minLength: number): { piece: Piece; rng: number } {
    let state = rng;
    const bent = next(state);
    state = bent.rng;
    const wordPick = pick(state, words);
    state = wordPick.rng;
    const letters = [...wordPick.item];
    // Parça kelimenin tamamı olmaz: tam kelime konduğu anda kendiliğinden silinir ve bedava puan olur.
    const maxSize = letters.length >= minLength ? letters.length - 1 : letters.length;
    let shape: ShapeId;
    if (bent.value < bentRate && maxSize >= 3) {
      const s = pick(state, maxSize >= 4 ? BENT : BENT.filter((b) => b !== "square"));
      shape = s.item;
      state = s.rng;
    } else {
      const lengths = [1, 2, 3, 4].filter((n) => n <= maxSize);
      // Kısa parçalar daha sık: 1 → 1, 2 → 3, 3 → 3, 4 → 1 ağırlık.
      const weighted = lengths.flatMap((n) => Array<number>(n === 2 || n === 3 ? 3 : 1).fill(n));
      const len = pick(state, weighted);
      state = len.rng;
      const dir = next(state);
      state = dir.rng;
      shape = dir.value < 0.5 ? STRAIGHT[len.item]!.h : STRAIGHT[len.item]!.v;
    }
    const size = SHAPES[shape].length;
    // Kelimenin ortasından kesilen parça ("RDEŞ") oyuncuya anlamsız gelir: yalnız baş, son ya da kelimenin tamamı.
    const side = next(state);
    state = side.rng;
    const start = side.value < 0.55 ? 0 : letters.length - size;
    return { piece: makePiece(id, shape, letters.slice(start, start + size)), rng: state };
  }

  /**
   * Tepsideki düz bir parçanın devamı: parça bir kelimenin başıysa sonunu, sonuysa başını verir (KAR → DEŞ,
   * DEŞ → KAR). Böylece tepsideki parçalar birbirini tamamlar.
   */
  function partner(rng: number, id: number, tray: readonly Piece[], minLength: number): { piece: Piece; rng: number } | null {
    const options: { letters: string[]; vertical: boolean; total: number }[] = [];
    for (const p of tray) {
      const straight = p.cells.every((c) => c.dr === 0) || p.cells.every((c) => c.dc === 0);
      if (!straight) continue;
      const vertical = p.cells.length > 1 && p.cells.every((c) => c.dc === 0);
      const text = p.cells.map((c) => c.letter).join("");
      const n = [...text].length;
      const [lo, hi] = prefixRange(words, text);
      for (let w = lo; w < hi && w < lo + 200; w++) {
        const rest = [...words[w]!].slice(n);
        if (rest.length >= 1 && rest.length <= 4 && n + rest.length >= minLength) options.push({ letters: rest, vertical, total: n + rest.length });
      }
      const [rlo, rhi] = prefixRange(reversed, [...text].reverse().join(""));
      for (let w = rlo; w < rhi && w < rlo + 200; w++) {
        const rest = [...reversed[w]!].slice(n).reverse();
        if (rest.length >= 1 && rest.length <= 4 && n + rest.length >= minLength) options.push({ letters: rest, vertical, total: n + rest.length });
      }
    }
    if (options.length === 0) return null;
    const weighted = options.flatMap((o) => Array<(typeof options)[number]>(o.total).fill(o));
    const chosen = pick(rng, weighted);
    const shape = chosen.item.vertical ? STRAIGHT[chosen.item.letters.length]!.v : STRAIGHT[chosen.item.letters.length]!.h;
    return { piece: makePiece(id, shape, chosen.item.letters), rng: chosen.rng };
  }

  return (rng, context) => {
    let state = rng;
    if (context.board) {
      const roll = next(state);
      state = roll.rng;
      if (roll.value < completeRate) {
        const options = completions(context.board, context.minWordLength ?? 3);
        if (options.length > 0) {
          // Uzun kelimeyi tamamlayan seçenek daha değerli: ağırlık = kelime uzunluğu.
          const weighted = options.flatMap((o) => Array<Completion>(o.total).fill(o));
          const chosen = pick(state, weighted);
          state = chosen.rng;
          const letters = [...chosen.item.letters];
          const shape = chosen.item.vertical ? STRAIGHT[letters.length]!.v : STRAIGHT[letters.length]!.h;
          return { piece: makePiece(context.id, shape, letters), rng: state };
        }
      }
    }
    if (context.tray && context.tray.length > 0) {
      const roll = next(state);
      state = roll.rng;
      if (roll.value < partnerRate) {
        const made = partner(state, context.id, context.tray, context.minWordLength ?? 3);
        if (made) return made;
      }
    }
    if (randomRate > 0) {
      const roll = next(state);
      state = roll.rng;
      if (roll.value < randomRate) return randomSource(state, context);
    }
    return fragment(state, context.id, context.minWordLength ?? 3);
  };
}
