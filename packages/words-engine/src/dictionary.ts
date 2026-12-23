import { seedFromString } from "./random";
import type { Dictionary } from "./words";

/**
 * Sözlük: Türkçe normalizasyon, trie ve derlenmiş sözlük dosyasının (#204) okunması.
 *
 * Derleyici (`packages/words-dictionary`) ve oyun aynı `normalizeWord` fonksiyonunu kullanır;
 * böylece derlemede kabul edilen bir kelime oyunda da aynı biçimde aranır.
 */

/** Oyunun alfabesi: Türk alfabesinin 29 büyük harfi. */
export const TURKISH_ALPHABET = "ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ";
const ALPHABET_PATTERN = new RegExp(`^[${TURKISH_ALPHABET}]+$`, "u");

/**
 * Bir kelimeyi oyun biçimine çevirir: NFC, Türkçe büyük harf (i→İ, ı→I), şapkalı ünlüler
 * düz ünlüye (Â→A, Î→İ, Û→U). Alfabe dışı karakter, boşluk ya da tire içerirse `null`.
 *
 * `toLocaleUpperCase("tr-TR")` yerine el ile dönüşüm: sonuç Intl desteğine (ör. Hermes
 * yapılandırmasına) bağlı olmasın, her platformda aynı çıksın.
 */
export function normalizeWord(raw: string): string | null {
  // "İ".toLowerCase() JavaScript'te "i" + birleşen nokta (U+0307) verir ve NFC bunu birleştirmez:
  // noktalı i'nin fazladan noktası atılır.
  const nfc = raw.normalize("NFC").replace(/i\u0307/g, "i").trim();
  if (nfc.length === 0) return null;
  const upper = nfc.replace(/i/g, "İ").replace(/ı/g, "I").toUpperCase();
  const plain = upper.replace(/Â/g, "A").replace(/Î/g, "İ").replace(/Û/g, "U");
  return ALPHABET_PATTERN.test(plain) ? plain : null;
}

type TrieNode = { end: boolean; next: Map<string, TrieNode> };

export type PrefixDictionary = Dictionary & {
  /** Bu önekle başlayan en az bir kelime var mı (#206 üreticisi için). */
  hasPrefix(prefix: string): boolean;
  readonly size: number;
};

/** Normalleştirilmiş kelimelerden trie kurar. Normalleştirilemeyen girdi atlanır. */
export function createTrieDictionary(words: Iterable<string>): PrefixDictionary {
  const root: TrieNode = { end: false, next: new Map() };
  let size = 0;
  for (const raw of words) {
    const word = normalizeWord(raw);
    if (!word) continue;
    let node = root;
    for (const letter of word) {
      let child = node.next.get(letter);
      if (!child) {
        child = { end: false, next: new Map() };
        node.next.set(letter, child);
      }
      node = child;
    }
    if (!node.end) {
      node.end = true;
      size++;
    }
  }
  const walk = (text: string): TrieNode | null => {
    let node: TrieNode | undefined = root;
    for (const letter of text) {
      node = node.next.get(letter);
      if (!node) return null;
    }
    return node;
  };
  return {
    has: (word) => walk(word)?.end === true,
    hasPrefix: (prefix) => walk(prefix) !== null,
    size,
  };
}

/**
 * Sıralı, tekil, normalleştirilmiş listeden sözlük: ikili arama. Bellekte yalnız liste durur, trie
 * düğümleri yok. 200 bin kelimelik sözlükte trie ~85 MB tutarken bu, metnin kendisi kadar yer kaplar.
 * Liste kod noktası sırasında olmalıdır (derlenmiş sözlük dosyası öyledir); denetimi çağıran yapar.
 */
export function createSortedDictionary(sorted: readonly string[]): PrefixDictionary {
  const lowerBound = (text: string): number => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (sorted[mid]! < text) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return {
    has: (word) => {
      const i = lowerBound(word);
      return i < sorted.length && sorted[i] === word;
    },
    hasPrefix: (prefix) => {
      const i = lowerBound(prefix);
      return i < sorted.length && sorted[i]!.startsWith(prefix);
    },
    size: sorted.length,
  };
}

/** Derlenmiş sözlük dosyasının biçimi. Kelimeler sıralı, `\n` ile birleştirilmiş tek metin. */
export type DictionaryAsset = {
  readonly format: "quadro-words-dictionary";
  readonly formatVersion: 1;
  readonly locale: "tr-TR";
  readonly source: { readonly name: string; readonly license: string; readonly url?: string; readonly revision?: string };
  readonly minLength: number;
  readonly maxLength: number;
  readonly count: number;
  /** `words` metninin FNV-1a özeti: kesilmiş ya da bozulmuş dosyayı yakalar. */
  readonly checksum: number;
  /** Harf ekonomisi: harflerin sözlükteki yüzdesi (#206 üreticisi kullanır). */
  readonly letterFrequency: Readonly<Record<string, number>>;
  readonly words: string;
};

export type AssetCheck = { ok: true; asset: DictionaryAsset; dictionary: PrefixDictionary } | { ok: false; reason: string };

/** Sözlük dosyasını doğrular ve sözlüğe çevirir. Hiçbir alana körü körüne güvenilmez. */
export function loadDictionaryAsset(value: unknown): AssetCheck {
  if (!value || typeof value !== "object") return { ok: false, reason: "not-an-object" };
  const asset = value as Partial<DictionaryAsset>;
  if (asset.format !== "quadro-words-dictionary" || asset.formatVersion !== 1) return { ok: false, reason: "format" };
  if (asset.locale !== "tr-TR") return { ok: false, reason: "locale" };
  if (typeof asset.words !== "string" || typeof asset.count !== "number" || typeof asset.checksum !== "number") {
    return { ok: false, reason: "fields" };
  }
  if (seedFromString(asset.words) !== asset.checksum) return { ok: false, reason: "checksum" };
  const list = asset.words.length > 0 ? asset.words.split("\n") : [];
  if (list.length !== asset.count) return { ok: false, reason: "count" };
  const min = asset.minLength ?? 0;
  const max = asset.maxLength ?? Number.MAX_SAFE_INTEGER;
  for (let index = 0; index < list.length; index++) {
    const word = list[index]!;
    if (normalizeWord(word) !== word) return { ok: false, reason: `not-normalized:${index}` };
    const length = [...word].length;
    if (length < min || length > max) return { ok: false, reason: `length:${index}` };
    if (index > 0 && list[index - 1]! >= word) return { ok: false, reason: `order:${index}` };
  }
  // Sıra ve tekillik yukarıda denetlendi: ikili arama güvenli.
  return { ok: true, asset: asset as DictionaryAsset, dictionary: createSortedDictionary(list) };
}
