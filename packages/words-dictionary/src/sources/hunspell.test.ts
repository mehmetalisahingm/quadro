import { describe, expect, it } from "vitest";

import { parseAffixes, parseHunspell, plausibleEnding } from "./hunspell";

const AFF = ["LANG tr_TR", "SET UTF-8", "FLAG num", "", "SFX 1 N 1", "SFX 1 0 lar .", "", "SFX 2 N 1", "SFX 2 0 ak .", "", "SFX 3 N 1", "SFX 3 0 a .", "", "SFX 4 N 1", "SFX 4 p bı ."].join("\n");
// "yatm" sıkıştırma parçası: yalnız ekle (yatmak) kelime olur. "kanal" hem kök hem de kana + l biçimi olarak geçer.
const DIC = ["5", "kitap/1,4", "yatm/2", "kana/3,6", "kanal/1", "araba"].join("\n");

describe("hunspell okuyucusu", () => {
  it("ek kurallarını okur (sil + ekle)", () => {
    const rules = parseAffixes(AFF);
    expect(rules.get("1")).toEqual([{ strip: "", add: "lar" }]);
    expect(rules.get("4")).toEqual([{ strip: "p", add: "bı" }]);
  });

  it("ekli biçimleri üretir, sıkıştırma parçası kökü almaz", () => {
    const aff = `${AFF}\n\nSFX 6 N 1\nSFX 6 0 l .`;
    const words = parseHunspell(DIC, aff, { maxLength: 9, stems: "attested" }).map((c) => c.raw);
    expect(words).toEqual(expect.arrayContaining(["kitaplar", "kitabı", "yatmak", "kanaa", "kanal", "kanallar"]));
    expect(words).not.toContain("yatm");
    // kitap tek başına başka bir biçim olarak geçmiyor: doğrulanmamış kök alınmaz.
    expect(words).not.toContain("kitap");
    // Eki olmayan ve başka biçim olarak geçmeyen kök de alınmaz.
    expect(words).not.toContain("araba");
  });

  it("doğrulama kapatılınca bütün kökler gelir; genişletme kapatılınca ekli biçim gelmez", () => {
    const all = parseHunspell(DIC, AFF, { maxLength: 9, stems: "all", expand: false }).map((c) => c.raw);
    expect(all).toEqual(["kitap", "yatm", "kana", "kanal", "araba"]);
  });

  it("uzunluk sınırını aşan biçim üretilmez", () => {
    const words = parseHunspell(DIC, AFF, { maxLength: 6 }).map((c) => c.raw);
    expect(words).not.toContain("kitaplar");
    expect(words).toContain("yatmak");
  });
});

describe("kök sonu sezgisi", () => {
  it("yaygın kökleri tutar, sıkıştırma parçalarını atar", () => {
    for (const w of ["banyo", "uyku", "kargo", "fabrika", "helva", "kurt", "dost", "renk", "film", "harf", "kitap"]) expect([w, plausibleEnding(w)]).toEqual([w, true]);
    for (const w of ["yatm", "getr", "topç", "zorl", "gözl", "deşm", "kılıfl", "yapıld"]) expect([w, plausibleEnding(w)]).toEqual([w, false]);
  });

  it("varsayılan politika: ek alan ve doğal biten kök gelir, parça gelmez", () => {
    const dic = ["3", "banyo/1,2,3", "yatm/1,2,3", "nadir/1"].join("\n");
    const aff = ["SFX 1 N 1", "SFX 1 0 lar .", "SFX 2 N 1", "SFX 2 0 da .", "SFX 3 N 1", "SFX 3 0 yu ."].join("\n");
    const words = parseHunspell(dic, aff, { maxLength: 9, expand: false }).map((c) => c.raw);
    expect(words).toEqual(["banyo"]);
  });
});
