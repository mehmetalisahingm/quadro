import { ENGINE_VERSION, seedFromString } from "@quadro/words-engine";

const DAY_MS = 86_400_000;
/** Türkiye saati (UTC+3, yaz saati yok). Ortak bulmaca herkeste aynı anda değişsin diye cihaz dilimi kullanılmaz. */
const OFFSET_MS = 3 * 3_600_000;

/** 1 Ocak 1970'ten beri geçen Türkiye günü. */
export const dayNumber = (nowMs: number): number => Math.floor((nowMs + OFFSET_MS) / DAY_MS);
/** Pazartesi başlayan hafta numarası (gün 0 perşembedir). */
export const weekNumber = (day: number): number => Math.floor((day + 3) / 7);
/** Dört haftalık sezon. */
export const seasonNumber = (day: number): number => Math.floor(weekNumber(day) / 4);
export const dayKey = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** Günün ortak tohumu. Motor sürümü dahildir: farklı motorların parça dizisi aynı sayılmaz. */
export const dailySeed = (day: number): number => seedFromString(`quadro-words:daily:${ENGINE_VERSION}:${dayKey(day)}`);
/** Haftalık turnuvanın ortak tohumu. */
export const weeklySeed = (day: number): number => seedFromString(`quadro-words:weekly:${ENGINE_VERSION}:${weekNumber(day)}`);
