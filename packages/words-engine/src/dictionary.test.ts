import { describe, expect, it } from "vitest";

import { createSortedDictionary, createTrieDictionary, loadDictionaryAsset, normalizeWord, type DictionaryAsset } from "./dictionary";
import { seedFromString } from "./random";

describe("Türkçe normalizasyon", () => {
  it("i/ı ve İ/I'yi Türkçe kurala göre büyütür", () => {
    expect(normalizeWord("kalem")).toBe("KALEM");
    expect(normalizeWord("kart")).toBe("KART");
    expect(normalizeWord("ılık")).toBe("ILIK");
    expect(normalizeWord("işık")).toBe("İŞIK");
    expect(normalizeWord("İzmir")).toBe("İZMİR");
  });

  it("şapkalı ünlüleri düzleştirir: âşık ve aşık aynı kelime olur", () => {
    expect(normalizeWord("âşık")).toBe("AŞIK");
    expect(normalizeWord("aşık")).toBe("AŞIK");
    expect(normalizeWord("hâlâ")).toBe("HALA");
    expect(normalizeWord("îman")).toBe("İMAN");
    expect(normalizeWord("Ûmran")).toBe("UMRAN");
  });

  it("ayrışık (NFD) Unicode girdiyi NFC'ye çevirir", () => {
    const decomposed = "s\u0327eker"; // ş = s + birleşen çengel
    expect(decomposed).not.toBe("şeker");
    expect(normalizeWord(decomposed)).toBe("ŞEKER");
    // JavaScript'te "İNCİR".toLowerCase() → "i̇nci̇r" (i + U+0307): yine İNCİR olmalı.
    expect(normalizeWord("İNCİR".toLowerCase())).toBe("İNCİR");
    expect(normalizeWord("i\u0307nci\u0307r")).toBe("İNCİR");
  });

  it("alfabe dışı karakter, boşluk, tire ve rakam içereni reddeder", () => {
    for (const bad of ["", "  ", "show", "taxi", "wifi", "ab-cd", "iki kelime", "kale1", "kale'm", "ÆON"]) {
      expect(normalizeWord(bad)).toBeNull();
    }
  });
});

describe("trie sözlük", () => {
  const dictionary = createTrieDictionary(["kalem", "KALE", "kart", "aşık", "âşık", "show", "kale"]);

  it("normalleştirilmiş kelimeyi bulur, tekrarları ve geçersizi saymaz", () => {
    expect(dictionary.size).toBe(4);
    expect(dictionary.has("KALEM")).toBe(true);
    expect(dictionary.has("KART")).toBe(true);
    expect(dictionary.has("AŞIK")).toBe(true);
    expect(dictionary.has("SHOW")).toBe(false);
  });

  it("bilinmeyen kelimeyi ve çekimli biçimi reddeder", () => {
    expect(dictionary.has("KALEMLER")).toBe(false);
    expect(dictionary.has("KARTI")).toBe(false);
    expect(dictionary.has("KAL")).toBe(false);
    expect(dictionary.has("ZZZZ")).toBe(false);
  });

  it("önek araması", () => {
    expect(dictionary.hasPrefix("KAL")).toBe(true);
    expect(dictionary.hasPrefix("KALEM")).toBe(true);
    expect(dictionary.hasPrefix("KALEMS")).toBe(false);
    expect(dictionary.hasPrefix("")).toBe(true);
  });
});

describe("sözlük dosyası", () => {
  const words = ["AŞIK", "KALE", "KALEM", "KART"].join("\n");
  const asset: DictionaryAsset = {
    format: "quadro-words-dictionary",
    formatVersion: 1,
    locale: "tr-TR",
    source: { name: "test", license: "test" },
    minLength: 4,
    maxLength: 7,
    count: 4,
    checksum: seedFromString(words),
    letterFrequency: {},
    words,
  };

  it("geçerli dosyayı yükler", () => {
    const loaded = loadDictionaryAsset(asset);
    expect(loaded.ok && loaded.dictionary.has("KALEM")).toBe(true);
  });

  it("kesilmiş, sırasız, normalleştirilmemiş ya da boyu aşan dosyayı reddeder", () => {
    expect(loadDictionaryAsset({ ...asset, words: words.slice(0, -2) })).toMatchObject({ ok: false, reason: "checksum" });
    expect(loadDictionaryAsset({ ...asset, count: 5 })).toMatchObject({ ok: false, reason: "count" });
    const swapped = ["KALE", "AŞIK", "KALEM", "KART"].join("\n");
    expect(loadDictionaryAsset({ ...asset, words: swapped, checksum: seedFromString(swapped) })).toMatchObject({ ok: false, reason: "order:1" });
    const lower = ["AŞIK", "kale", "KALEM", "KART"].join("\n");
    expect(loadDictionaryAsset({ ...asset, words: lower, checksum: seedFromString(lower) })).toMatchObject({ ok: false, reason: "not-normalized:1" });
    const long = ["AŞIK", "KALEMLİKLER"].join("\n");
    expect(loadDictionaryAsset({ ...asset, words: long, count: 2, checksum: seedFromString(long) })).toMatchObject({ ok: false, reason: "length:1" });
    expect(loadDictionaryAsset({ ...asset, format: "other" })).toMatchObject({ ok: false, reason: "format" });
    expect(loadDictionaryAsset(null)).toMatchObject({ ok: false });
  });
});

describe("sıralı sözlük", () => {
  it("trie ile aynı cevapları verir", () => {
    const words = ["ARA", "ARABA", "ARI", "KAN", "KANAL", "KANAT", "ŞEKER", "ÇAY", "İNCİ"];
    const sorted = [...words].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const a = createSortedDictionary(sorted);
    const b = createTrieDictionary(words);
    for (const q of ["ARA", "AR", "ARAB", "ARABAL", "KANA", "KANAL", "KANALI", "Ş", "ŞEK", "ÇA", "İN", "Z", "", "ÇAYLAR"]) {
      expect([q, a.has(q), a.hasPrefix(q)]).toEqual([q, b.has(q), b.hasPrefix(q)]);
    }
    expect(a.size).toBe(b.size);
  });
});
