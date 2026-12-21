import { createRandom, seedFromString } from "@quadro/words-engine";

import { weekNumber } from "./calendar";

export const METRICS = ["moves", "words", "longWords", "score", "games"] as const;
export type Metric = (typeof METRICS)[number];
export type Counters = Readonly<Record<Metric, number>>;
export const ZERO_COUNTERS: Counters = { moves: 0, words: 0, longWords: 0, score: 0, games: 0 };

export type Period = "daily" | "weekly";
/** Kimlik dönemi de içerir; ödül kaydında (claimed) tekrar almayı bu kimlik engeller. */
export type Mission = { readonly id: string; readonly metric: Metric; readonly target: number; readonly xp: number };

/** Hedefler ilk ayardır; #210 ölçümünden sonra ayarlanır. */
const TARGETS: Readonly<Record<Period, Readonly<Record<Metric, readonly number[]>>>> = {
  daily: { moves: [20, 30], words: [5, 8], longWords: [1, 2], score: [100, 200], games: [1, 2] },
  weekly: { moves: [120, 180], words: [30, 45], longWords: [5, 8], score: [700, 1200], games: [5, 8] },
};
const COUNT: Readonly<Record<Period, number>> = { daily: 3, weekly: 2 };
const XP: Readonly<Record<Period, number>> = { daily: 50, weekly: 200 };

/** Dönemin görevleri: herkeste aynı, birbirinden farklı ölçütlerde. */
export function missionsFor(period: Period, day: number): Mission[] {
  const key = period === "daily" ? day : weekNumber(day);
  const random = createRandom(seedFromString(`quadro-words:missions:${period}:${key}`));
  const pool: Metric[] = [...METRICS];
  return Array.from({ length: COUNT[period] }, () => {
    const metric = pool.splice(Math.floor(random() * pool.length), 1)[0]!;
    const options = TARGETS[period][metric];
    return { id: `${period}:${key}:${metric}`, metric, target: options[Math.floor(random() * options.length)]!, xp: XP[period] };
  });
}

export type Achievement = { readonly id: string; readonly metric: Metric; readonly target: number; readonly xp: number };
export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: "ach:words-10", metric: "words", target: 10, xp: 50 },
  { id: "ach:words-500", metric: "words", target: 500, xp: 300 },
  { id: "ach:long-25", metric: "longWords", target: 25, xp: 150 },
  { id: "ach:games-50", metric: "games", target: 50, xp: 200 },
  { id: "ach:score-10000", metric: "score", target: 10_000, xp: 300 },
];

/** Ücretsiz temalar: seviyeyle açılır, satın alınmaz, rastgele kutu yoktur. */
export const THEMES: readonly { readonly id: string; readonly level: number }[] = [
  { id: "classic", level: 1 },
  { id: "sea", level: 3 },
  { id: "forest", level: 6 },
  { id: "night", level: 10 },
];

/** Seviye n'e ulaşmak için toplam 50·n·(n−1) XP: 2 → 100, 3 → 300, 4 → 600. */
export const xpForLevel = (level: number): number => 50 * level * (level - 1);
export function levelForXp(xp: number): number {
  return Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * xp) / 50)) / 2));
}
