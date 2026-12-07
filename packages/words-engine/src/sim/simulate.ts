import type { EngineConfig } from "../config";
import type { PrefixDictionary } from "../dictionary";
import { applyMove, createGame } from "../game";
import type { PieceSource } from "../pieces";
import { createRandom, seedFromString } from "../random";
import type { Policy } from "./policies";

/** Tek bir simülasyon oyununun sonucu. */
export type GameRecord = {
  readonly seed: number;
  readonly moves: number;
  readonly score: number;
  readonly words: number;
  /** Oyun doğal olarak bitti mi (yoksa hamle sınırına mı ulaşıldı). */
  readonly over: boolean;
};

export type PlayOptions = {
  readonly seed: number;
  readonly policy: Policy;
  readonly dictionary: PrefixDictionary;
  readonly source: PieceSource;
  readonly config?: Partial<EngineConfig>;
  readonly maxMoves?: number;
};

/** Bir oyunu bot ile sonuna kadar (ya da hamle sınırına kadar) oynar. Kurtarma kullanılmaz. */
export function playGame({ seed, policy, dictionary, source, config, maxMoves = 300 }: PlayOptions): GameRecord {
  // Botun rastgeleliği oyunun tohumundan ve bot adından türetilir: parça dizisini etkilemez.
  const random = createRandom((seed ^ seedFromString(policy.name)) >>> 0);
  let state = createGame({ seed, source, ...(config ? { config } : {}) });
  while (!state.over && state.moveCount < maxMoves) {
    const move = policy.choose(state, { dictionary, random });
    if (!move) break;
    const outcome = applyMove(state, move, dictionary, source);
    if (!outcome.ok) throw new Error(`seed ${seed}: bot yasadışı hamle seçti (${outcome.reason})`);
    state = outcome.state;
  }
  return { seed, moves: state.moveCount, score: state.score, words: state.wordCount, over: state.over };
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
};

function distribution(values: readonly number[]): Distribution {
  if (values.length === 0) return { mean: 0, p10: 0, p50: 0, p90: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
  const mean = sorted.reduce((sum, v) => sum + v, 0) / sorted.length;
  return { mean: Math.round(mean * 100) / 100, p10: at(0.1), p50: at(0.5), p90: at(0.9) };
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
  };
}
