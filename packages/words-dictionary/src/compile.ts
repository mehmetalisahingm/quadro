import { normalizeWord, seedFromString, TURKISH_ALPHABET, type DictionaryAsset } from "@quadro/words-engine";

import type { Candidate } from "./sources/types";

export type CompileOptions = {
  readonly minLength: number;
  readonly maxLength: number;
  /** Alınacak kelime türleri. Varsayılan isim, sıfat, zarf. Fiil mastarı sahip kararıyla açılır. */
  readonly includePos: readonly string[];
  /** Editoryal yasak liste (normalleştirilmiş). Hakaret, argo vb. (#204, #216). */
  readonly blocklist: ReadonlySet<string>;
  readonly source: DictionaryAsset["source"];
};

export const DEFAULT_POS = ["noun", "adj", "adv"] as const;

export type RejectReason = "invalid-chars" | "too-short" | "too-long" | "pos" | "proper" | "abbreviation" | "blocked" | "duplicate";

export type CompileReport = {
  readonly candidates: number;
  readonly accepted: number;
  readonly rejected: Readonly<Record<RejectReason, number>>;
  /** Her red sebebinden ilk birkaç örnek (rapor ve inceleme için). */
  readonly samples: Readonly<Record<RejectReason, readonly string[]>>;
  readonly byLength: Readonly<Record<number, number>>;
};

const REASONS: RejectReason[] = ["invalid-chars", "too-short", "too-long", "pos", "proper", "abbreviation", "blocked", "duplicate"];

/**
 * Adayları sözlük dosyasına çevirir. Sonuç belirlenimcidir: aynı girdi her zaman bayt bayt
 * aynı dosyayı üretir (tarih ya da makineye bağlı alan yok). Sıra: normalleştir → türe ve
 * işaretlere göre ele → uzunluk → yasak liste → tekilleştir → sırala.
 */
export function compileDictionary(candidates: readonly Candidate[], options: CompileOptions): { asset: DictionaryAsset; report: CompileReport } {
  const rejected = Object.fromEntries(REASONS.map((r) => [r, 0])) as Record<RejectReason, number>;
  const samples = Object.fromEntries(REASONS.map((r) => [r, [] as string[]])) as Record<RejectReason, string[]>;
  const reject = (reason: RejectReason, raw: string) => {
    rejected[reason]++;
    if (samples[reason].length < 8) samples[reason].push(raw);
  };

  const include = new Set(options.includePos);
  const accepted = new Set<string>();
  for (const candidate of candidates) {
    // Kısaltmalar çoğunlukla büyük harfle yazılır ve özel ad işaretini de alır; raporda doğru
    // sebep görünsün diye önce kısaltma denetlenir.
    if (candidate.flags.includes("abbreviation")) { reject("abbreviation", candidate.raw); continue; }
    if (candidate.flags.includes("proper")) { reject("proper", candidate.raw); continue; }
    if (!include.has(candidate.pos)) { reject("pos", candidate.raw); continue; }
    const word = normalizeWord(candidate.raw);
    if (!word) { reject("invalid-chars", candidate.raw); continue; }
    const length = [...word].length;
    if (length < options.minLength) { reject("too-short", candidate.raw); continue; }
    if (length > options.maxLength) { reject("too-long", candidate.raw); continue; }
    if (options.blocklist.has(word)) { reject("blocked", candidate.raw); continue; }
    if (accepted.has(word)) { reject("duplicate", candidate.raw); continue; }
    accepted.add(word);
  }

  // Kod noktası sırası: platformdan ve yerel ayardan bağımsız, loadDictionaryAsset de bunu bekler.
  const list = [...accepted].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const words = list.join("\n");

  const counts = new Map<string, number>([...TURKISH_ALPHABET].map((letter) => [letter, 0]));
  let total = 0;
  for (const word of list) for (const letter of word) { counts.set(letter, (counts.get(letter) ?? 0) + 1); total++; }
  const letterFrequency = Object.fromEntries(
    [...counts].map(([letter, count]) => [letter, total === 0 ? 0 : Math.round((count / total) * 10000) / 100]),
  );

  const byLength: Record<number, number> = {};
  for (const word of list) byLength[[...word].length] = (byLength[[...word].length] ?? 0) + 1;

  const asset: DictionaryAsset = {
    format: "quadro-words-dictionary",
    formatVersion: 1,
    locale: "tr-TR",
    source: options.source,
    minLength: options.minLength,
    maxLength: options.maxLength,
    count: list.length,
    checksum: seedFromString(words),
    letterFrequency,
    words,
  };
  return { asset, report: { candidates: candidates.length, accepted: list.length, rejected, samples, byLength } };
}
