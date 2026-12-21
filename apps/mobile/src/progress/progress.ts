import { dayNumber, seasonNumber, weekNumber } from "./calendar";
import { ACHIEVEMENTS, METRICS, missionsFor, THEMES, levelForXp, ZERO_COUNTERS, type Counters, type Mission, type Period } from "./missions";

/**
 * İlerleme (#217). Saf ve çevrimdışı: zaman dışarıdan verilir, durum değişmez.
 *
 * Saat oynamasına karşı: her ödülün dönemli bir kimliği vardır ve kimlik yalnız bir kez ödenir.
 * Saati geri almak ödülü yeniden açmaz. İleri almak çevrimdışı engellenemez; ödüller yalnız
 * uygulama içi ve kozmetik olduğu için oyuncu cezalandırılmaz.
 */
export type Mode = "endless" | "daily" | "weekly";
const MODES: readonly Mode[] = ["endless", "daily", "weekly"];

export type Streak = {
  readonly count: number;
  readonly best: number;
  readonly lastDay: number | null;
  /** Kullanılabilir dinlenme günü: kaçırılan gün seriyi bozmaz. */
  readonly rests: number;
};
type PeriodCounters = { readonly key: number; readonly counters: Counters };
type EventMark = { readonly gameId: string; readonly seq: number };

export type Progress = {
  readonly version: 1;
  readonly xp: number;
  readonly season: { readonly key: number; readonly xp: number };
  readonly totals: Counters;
  readonly daily: PeriodCounters;
  readonly weekly: PeriodCounters;
  readonly claimed: readonly string[];
  readonly streak: Streak;
  /** Mod başına son işlenen olay; aynı hamle iki kez sayılmaz. */
  readonly marks: Readonly<Record<Mode, EventMark | null>>;
  readonly theme: string;
};

const MAX_RESTS = 2;
const REST_EVERY = 7;
export const DAILY_XP = 100;
export const LONG_WORD = 5;

export const EMPTY_PROGRESS: Progress = {
  version: 1,
  xp: 0,
  season: { key: 0, xp: 0 },
  totals: ZERO_COUNTERS,
  daily: { key: 0, counters: ZERO_COUNTERS },
  weekly: { key: 0, counters: ZERO_COUNTERS },
  claimed: [],
  streak: { count: 0, best: 0, lastDay: null, rests: 1 },
  marks: { endless: null, daily: null, weekly: null },
  theme: "classic",
};

export type MoveEvent = {
  readonly mode: Mode;
  /** Oyuna özgü, yeni oyunda değişen kimlik. */
  readonly gameId: string;
  /** Hamleden sonraki moveCount. */
  readonly seq: number;
  readonly points: number;
  readonly wordLengths: readonly number[];
  readonly over: boolean;
};

const add = (a: Counters, b: Counters): Counters => ({
  moves: a.moves + b.moves,
  words: a.words + b.words,
  longWords: a.longWords + b.longWords,
  score: a.score + b.score,
  games: a.games + b.games,
});

/** Gün, hafta ve sezon değiştiyse sayaçları sıfırlar. Toplamlar ve ödül kaydı korunur. */
export function rollover(p: Progress, nowMs: number): Progress {
  const day = dayNumber(nowMs);
  const week = weekNumber(day);
  const season = seasonNumber(day);
  return {
    ...p,
    daily: p.daily.key === day ? p.daily : { key: day, counters: ZERO_COUNTERS },
    weekly: p.weekly.key === week ? p.weekly : { key: week, counters: ZERO_COUNTERS },
    season: p.season.key === season ? p.season : { key: season, xp: 0 },
  };
}

/** Bir hamleyi sayar. Aynı ya da daha eski hamle yeniden gelirse (ör. yedekten dönüş) sayılmaz. */
export function recordMove(progress: Progress, event: MoveEvent, nowMs: number): Progress {
  const p = rollover(progress, nowMs);
  const mark = p.marks[event.mode];
  if (mark && mark.gameId === event.gameId && event.seq <= mark.seq) return p;
  const delta: Counters = {
    moves: 1,
    words: event.wordLengths.length,
    longWords: event.wordLengths.filter((n) => n >= LONG_WORD).length,
    score: event.points,
    games: event.over ? 1 : 0,
  };
  return {
    ...p,
    totals: add(p.totals, delta),
    daily: { ...p.daily, counters: add(p.daily.counters, delta) },
    weekly: { ...p.weekly, counters: add(p.weekly.counters, delta) },
    marks: { ...p.marks, [event.mode]: { gameId: event.gameId, seq: event.seq } },
  };
}

function pay(p: Progress, id: string, xp: number): Progress {
  if (p.claimed.includes(id)) return p;
  return { ...p, xp: p.xp + xp, season: { ...p.season, xp: p.season.xp + xp }, claimed: [...p.claimed, id] };
}

export type MissionStatus = Mission & { readonly value: number; readonly done: boolean; readonly claimed: boolean };

export function missionStatus(progress: Progress, period: Period, nowMs: number): MissionStatus[] {
  const p = rollover(progress, nowMs);
  const counters = p[period].counters;
  return missionsFor(period, dayNumber(nowMs)).map((m) => ({
    ...m,
    value: Math.min(counters[m.metric], m.target),
    done: counters[m.metric] >= m.target,
    claimed: p.claimed.includes(m.id),
  }));
}

/** Tamamlanan görevin ödülü. Bitmemiş, bilinmeyen ya da alınmış görev durumu değiştirmez. */
export function claimMission(progress: Progress, period: Period, id: string, nowMs: number): Progress {
  const p = rollover(progress, nowMs);
  const mission = missionStatus(p, period, nowMs).find((m) => m.id === id);
  return mission?.done ? pay(p, id, mission.xp) : p;
}

/** Ulaşılan başarımlar kendiliğinden ve bir kez ödenir. */
export function grantAchievements(progress: Progress, nowMs: number): Progress {
  return ACHIEVEMENTS.filter((a) => progress.totals[a.metric] >= a.target).reduce((p, a) => pay(p, a.id, a.xp), rollover(progress, nowMs));
}

function advanceStreak(streak: Streak, day: number): Streak {
  if (streak.lastDay !== null && day <= streak.lastDay) {
    // Saat geri alınmış ya da düzeltilmiş. Bir haftadan büyük fark yanlış saatten kalmadır: seri
    // korunur, yalnız bugüne hizalanır ki oyuncu gelecekteki tarihi beklemesin.
    return streak.lastDay - day > REST_EVERY ? { ...streak, lastDay: day } : streak;
  }
  const missed = streak.lastDay === null ? 0 : day - streak.lastDay - 1;
  const kept = missed <= streak.rests;
  const count = kept ? streak.count + 1 : 1;
  const rests = kept ? streak.rests - missed : streak.rests;
  return {
    count,
    best: Math.max(streak.best, count),
    lastDay: day,
    rests: count % REST_EVERY === 0 ? Math.min(MAX_RESTS, rests + 1) : rests,
  };
}

/**
 * Günlük oyunun bitişi. `startedDay` oyunun başladığı gündür: gece yarısını aşan oyun kendi gününe
 * yazılır. Günlük ödül ve seri aynı gün için bir kez işlenir.
 */
export function completeDaily(progress: Progress, startedDay: number, nowMs: number): Progress {
  const p = rollover(progress, nowMs);
  const id = `daily-game:${startedDay}`;
  if (startedDay > dayNumber(nowMs) || p.claimed.includes(id)) return p;
  return { ...pay(p, id, DAILY_XP), streak: advanceStreak(p.streak, startedDay) };
}

export const unlockedThemes = (p: Progress): string[] => THEMES.filter((t) => t.level <= levelForXp(p.xp)).map((t) => t.id);
export const selectTheme = (p: Progress, id: string): Progress => (unlockedThemes(p).includes(id) ? { ...p, theme: id } : p);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const isCounters = (v: unknown): v is Counters => isObject(v) && METRICS.every((m) => isCount(v[m]));
const isPeriod = (v: unknown): v is PeriodCounters => isObject(v) && isCount(v.key) && isCounters(v.counters);
const isMark = (v: unknown): boolean => v === null || (isObject(v) && typeof v.gameId === "string" && isCount(v.seq));

/** Kayıttan okur; doğrulanamayan kayıt null döner (çağıran boş ilerlemeyle başlar). */
export function parseProgress(raw: string | null): Progress | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(v) || v.version !== 1 || !isCount(v.xp) || !isCounters(v.totals) || !isPeriod(v.daily) || !isPeriod(v.weekly)) return null;
  const { season, streak, marks, claimed } = v;
  if (!isObject(season) || !isCount(season.key) || !isCount(season.xp)) return null;
  if (!Array.isArray(claimed) || !claimed.every((id) => typeof id === "string")) return null;
  if (!isObject(streak) || !isCount(streak.count) || !isCount(streak.best) || !isCount(streak.rests) || streak.rests > MAX_RESTS) return null;
  if (streak.lastDay !== null && !isCount(streak.lastDay)) return null;
  if (!isObject(marks) || !MODES.every((m) => isMark(marks[m]))) return null;
  const parsed = v as unknown as Progress;
  return typeof v.theme === "string" && unlockedThemes(parsed).includes(v.theme) ? parsed : { ...parsed, theme: "classic" };
}
