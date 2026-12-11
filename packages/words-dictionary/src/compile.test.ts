import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { loadDictionaryAsset } from "@quadro/words-engine";
import { describe, expect, it } from "vitest";

import { compileDictionary, DEFAULT_POS, type CompileOptions } from "./compile";
import { parsePlain } from "./sources/plain";
import { parseZemberek } from "./sources/zemberek";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

const options = (overrides: Partial<CompileOptions> = {}): CompileOptions => ({
  minLength: 3,
  maxLength: 7,
  includePos: DEFAULT_POS,
  blocklist: new Set(),
  source: { name: "örnek", license: "test" },
  ...overrides,
});

describe("Zemberek okuyucu", () => {
  const candidates = parseZemberek(read("../fixtures/zemberek-sample.dict"));
  const find = (raw: string) => candidates.filter((c) => c.raw === raw);

  it("türü, özel adı ve kısaltmayı okur; yorum satırını atlar", () => {
    expect(find("güzel")[0]).toMatchObject({ pos: "adj" });
    expect(find("hâlâ")[0]).toMatchObject({ pos: "adv" });
    expect(find("aman")[0]).toMatchObject({ pos: "interj" });
    expect(find("biz")[0]).toMatchObject({ pos: "pron" });
    expect(find("Ankara")[0]?.flags).toContain("proper");
    expect(find("TBMM")[0]?.flags).toContain("abbreviation");
    expect(candidates.some((c) => c.raw.startsWith("##"))).toBe(false);
  });

  it("türsüz -mak/-mek fiil mastarıdır; isim anlamı ayrıca satırdan gelir", () => {
    expect(find("okumak").map((c) => c.pos)).toEqual(["verb"]);
    expect(find("ekmek").map((c) => c.pos)).toEqual(["verb", "noun"]);
    expect(find("kalem").map((c) => c.pos)).toEqual(["noun", "noun"]);
  });
});

describe("derleyici", () => {
  const compiled = compileDictionary(parseZemberek(read("../fixtures/zemberek-sample.dict")), options());
  const words = compiled.asset.words.split("\n");

  it("kabul: KALEM, KART, AŞIK (âşık ile tek), HALA, GÜZEL, EKMEK (isim), AKŞAM, ÇOK (3 harf)", () => {
    expect(words).toEqual(["AKŞAM", "AŞIK", "EKMEK", "GÜZEL", "HALA", "KALEM", "KART", "ÇOK"]);
  });

  it("red: özel ad, kısaltma, fiil mastarı, ünlem, zamir, kısa, uzun, alfabe dışı, tekrar", () => {
    const { rejected, samples } = compiled.report;
    expect(samples.proper).toContain("Ankara");
    expect(samples.abbreviation).toContain("TBMM");
    expect(samples.pos).toEqual(expect.arrayContaining(["okumak", "aman", "biz"]));
    expect(samples["too-short"]).toEqual(expect.arrayContaining(["su", "ab"]));
    expect(samples["too-long"]).toContain("kalemtıraş");
    expect(samples["invalid-chars"]).toContain("show");
    expect(samples.duplicate).toEqual(expect.arrayContaining(["kalem", "âşık"]));
    expect(compiled.report.accepted + Object.values(rejected).reduce((a, b) => a + b, 0)).toBe(compiled.report.candidates);
  });

  it("fiil mastarları sahip kararıyla açılabilir", () => {
    const withVerbs = compileDictionary(parseZemberek(read("../fixtures/zemberek-sample.dict")), options({ includePos: [...DEFAULT_POS, "verb"] }));
    expect(withVerbs.asset.words.split("\n")).toContain("OKUMAK");
  });

  it("yasak listedeki kelime alınmaz", () => {
    const blocked = compileDictionary(parseZemberek(read("../fixtures/zemberek-sample.dict")), options({ blocklist: new Set(["KART"]) }));
    expect(blocked.asset.words.split("\n")).not.toContain("KART");
    expect(blocked.report.samples.blocked).toEqual(["kart"]);
  });

  it("belirlenimci: girdi sırası değişse de aynı dosya", () => {
    const shuffled = parseZemberek(read("../fixtures/zemberek-sample.dict")).reverse();
    expect(JSON.stringify(compileDictionary(shuffled, options()).asset)).toBe(JSON.stringify(compiled.asset));
  });

  it("çıktı motorun dosya doğrulamasından geçer; harf sıklıkları toplamı ~100", () => {
    const loaded = loadDictionaryAsset(JSON.parse(JSON.stringify(compiled.asset)));
    expect(loaded.ok && loaded.dictionary.has("AŞIK")).toBe(true);
    const total = Object.values(compiled.asset.letterFrequency).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(99.9);
    expect(total).toBeLessThan(100.1);
    expect(Object.keys(compiled.asset.letterFrequency)).toHaveLength(29);
  });
});

describe("projenin test sözlüğü", () => {
  it("derlenir, motor doğrulamasından geçer ve repodaki dosyayla aynıdır (güncel tutulmalı)", () => {
    const { asset } = compileDictionary(parsePlain(read("../data/test-words.tr.txt")), options({
      source: { name: "Quadro test sözlüğü", license: "Quadro projesinin kendi listesi (yalnız test)" },
    }));
    expect(loadDictionaryAsset(asset).ok).toBe(true);
    const committed = read("../../../apps/mobile/assets/dictionary/test.tr.json");
    expect(committed).toBe(`${JSON.stringify(asset, null, 1)}\n`);
  });
});
