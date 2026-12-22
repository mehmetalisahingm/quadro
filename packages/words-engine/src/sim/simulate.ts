import type { EngineConfig } from "../config";
import type { PrefixDictionary } from "../dictionary";
import { applyMove, createGame, rotate, shuffle, type GameState } from "../game";
import type { PieceSource } from "../pieces";
import { createRandom, seedFromString } from "../random";
import { legalMoves, type Policy } from "./policies";

/** Tek bir simülasyon oyununun sonucu. */
export type GameRecord = {
  readonly seed: number;
  readonly moves: number;
  readonly score: number;
  readonly words: number;
  /** Oyun doğal olarak bitti mi (yoksa hamle sınırına mı ulaşıldı). */
  readonly over: boolean;
  /** #215 güçleri (yalnız `abilities` açıkken): döndürme, karıştırma, altınlı kelime, konulan joker sayısı. */
  readonly rotations?: number;
  readonly shuffles?: number;
  readonly goldWords?: number;
  readonly jokers?: number;
};

export type PlayOptions = {
  readonly seed: number;
  readonly policy: Policy;
  readonly dictionary: PrefixDictionary;
  readonly source: PieceSource;
  readonly config?: Partial<EngineConfig>;
  readonly maxMoves?: number;
  /**
   * #215 güçlerini kullanan bot: hiçbir parça olduğu yönüyle sığmazsa döndürmeyi dener, oyun bitince
   * karıştırma hakkı varsa tepsiyi yeniler. Temkinli bir oyuncu modelidir (güçleri puan için değil,
   * yalnız sıkışınca kullanır): güçlerin katkısını olduğundan az gösterebilir. Gerçek oyuncu ölçüsü değildir;
   * bot sözlüğün tamamını bilir.
   */
  readonly abilities?: boolean;
};

/** Sıkışınca: tek bir parçayı 1–3 kez döndürüp hamle bulunan ilk yönü döndürür. */
export function rotateUntilPlayable(state: GameState): { state: GameState; turns: number } | null {
  for (let slot = 0; slot < state.tray.length; slot++) {
    let turned = state;
    for (let turn = 1; turn < 4; turn++) {
      const out = rotate(turned, slot);
      if (!out.ok) break;
      turned = out.state;
      if (legalMoves(turned).length > 0) return { state: turned, turns: turn };
    }
  }
  return null;
}

/** Bir oyunu bot ile sonuna kadar (ya da hamle sınırına kadar) oynar. Kurtarma kullanılmaz. */
export function playGame({ seed, policy, dictionary, source, config, maxMoves = 300, abilities = false }: PlayOptions): GameRecord {
  // Botun rastgeleliği oyunun tohumundan ve bot adından türetilir: parça dizisini etkilemez.
  const random = createRandom((seed ^ seedFromString(policy.name)) >>> 0);
  let state = createGame({ seed, source, ...(config ? { config } : {}) });
  let rotations = 0;
  let shuffles = 0;
  let goldWords = 0;
  let jokers = 0;
  while (state.moveCount < maxMoves) {
    if (state.over) {
      if (!abilities) break;
      const shuffled = shuffle(state, source);
      if (!shuffled.ok) break;
      shuffles++;
      state = shuffled.state;
      continue;
    }
    let move = policy.choose(state, { dictionary, random });
    if (!move && abilities) {
      const turned = rotateUntilPlayable(state);
      if (turned) {
        rotations += turned.turns;
        state = turned.state;
        move = policy.choose(state, { dictionary, random });
      }
    }
    if (!move) break;
    const outcome = applyMove(state, move, dictionary, source);
    if (!outcome.ok) throw new Error(`seed ${seed}: bot yasadışı hamle seçti (${outcome.reason})`);
    if (move.letter) jokers++;
    goldWords += outcome.result.words.filter((w) => w.gold).length;
    state = outcome.state;
  }
  const record: GameRecord = { seed, moves: state.moveCount, score: state.score, words: state.wordCount, over: state.over };
  return abilities ? { ...record, rotations, shuffles, goldWords, jokers } : record;
}

export type Distribution = { readonly mean: number; readonly p10: number; readonly p50: number; readonly p90: number };

export type Summary = {
  readonly games: number;
  /** İlk `earlyMoves` hamlede (dahil) doğal olarak biten oyun sayısı ve oranı. Hedef: makul bot için < %1. */
  readonly earlyMoves: number;
  readonly earlyGameOvers: number;
  readonly earlyGameOverRate: number;
  /** Hamle sınırına ulaşmadan biten oyunların oranı. */
  readonly overRate: number;
  readonly moves: Distribution;
  readonly score: Distribution;
  readonly wordsPerGame: number;
  readonly wordsPerMove: number;
  /** #215 güçleri, oyun başına ortalama (kayıtlarda varsa). */
  readonly abilities?: { readonly rotations: number; readonly shuffles: number; readonly goldWords: number; readonly jokers: number };
};

function distribution(values: readonly number[]): Distribution {
  if (values.length === 0) return { mean: 0, p10: 0, p50: 0, p90: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
  const mean = sorted.reduce((sum, v) => sum + v, 0) / sorted.length;
  return { mean: Math.round(mean * 100) / 100, p10: at(0.1), p50: at(0.5), p90: at(0.9) };
}

function perGame(records: readonly GameRecord[], pick: (r: GameRecord) => number | undefined): number {
  return Math.round((records.reduce((sum, r) => sum + (pick(r) ?? 0), 0) / records.length) * 100) / 100;
}

export function summarize(records: readonly GameRecord[], earlyMoves = 20): Summary {
  const games = records.length;
  const earlyGameOvers = records.filter((r) => r.over && r.moves <= earlyMoves).length;
  const totalMoves = records.reduce((sum, r) => sum + r.moves, 0);
  const totalWords = records.reduce((sum, r) => sum + r.words, 0);
  return {
    games,
    earlyMoves,
    earlyGameOvers,
    earlyGameOverRate: games === 0 ? 0 : earlyGameOvers / games,
    overRate: games === 0 ? 0 : records.filter((r) => r.over).length / games,
    moves: distribution(records.map((r) => r.moves)),
    score: distribution(records.map((r) => r.score)),
    wordsPerGame: games === 0 ? 0 : Math.round((totalWords / games) * 100) / 100,
    wordsPerMove: totalMoves === 0 ? 0 : Math.round((totalWords / totalMoves) * 1000) / 1000,
    ...(games > 0 && records.every((r) => r.rotations !== undefined)
      ? {
          abilities: {
            rotations: perGame(records, (r) => r.rotations),
            shuffles: perGame(records, (r) => r.shuffles),
            goldWords: perGame(records, (r) => r.goldWords),
            jokers: perGame(records, (r) => r.jokers),
          },
        }
      : {}),
  };
}
