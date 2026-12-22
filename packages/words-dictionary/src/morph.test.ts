import { describe, expect, it } from "vitest";

import { acceptedForms, inflect } from "./morph";

describe("çekim üreticisi", () => {
  it("ünlü uyumu ve kaynaştırma: ARABA, OKUL, EV, GÜL", () => {
    expect(inflect("ARABA")).toEqual(expect.arrayContaining(["ARABALAR", "ARABAYI", "ARABAYA", "ARABADA", "ARABADAN", "ARABASI", "ARABANIN", "ARABAYLA"]));
    expect(inflect("OKUL")).toEqual(expect.arrayContaining(["OKULLAR", "OKULU", "OKULA", "OKULDA", "OKULDAN", "OKULUN"]));
    expect(inflect("EV")).toEqual(expect.arrayContaining(["EVLER", "EVİ", "EVE", "EVDE", "EVDEN", "EVİN"]));
    expect(inflect("GÜL")).toEqual(expect.arrayContaining(["GÜLLER", "GÜLÜ", "GÜLDE", "GÜLÜN"]));
  });

  it("sert ünsüzden sonra d → t, c → ç", () => {
    expect(inflect("KİTAP")).toEqual(expect.arrayContaining(["KİTAPTA", "KİTAPTAN"]));
    expect(inflect("KUŞ")).toEqual(expect.arrayContaining(["KUŞTA", "KUŞTAN"]));
  });

  it("yumuşama ve alıntı uyumu iki biçim üretir (doğrusunu süzgeç seçer)", () => {
    expect(inflect("KİTAP")).toEqual(expect.arrayContaining(["KİTAPI", "KİTABI"]));
    expect(inflect("RENK")).toEqual(expect.arrayContaining(["RENGİ"]));
    expect(inflect("SOKAK")).toEqual(expect.arrayContaining(["SOKAĞI"]));
    expect(inflect("SAAT")).toEqual(expect.arrayContaining(["SAATİ", "SAATI"]));
  });

  it("fiiller: emir, geçmiş, geniş zaman (iki aday), -mış, -ış, -ma, -ıp; t → d", () => {
    expect(inflect("GELMEK")).toEqual(expect.arrayContaining(["GEL", "GELDİ", "GELDİM", "GELDİK", "GELİR", "GELER", "GELMİŞ", "GELİŞ", "GELME", "GELİP", "GELMEZ"]));
    expect(inflect("OKUMAK")).toEqual(expect.arrayContaining(["OKU", "OKUDU", "OKUR", "OKUYUŞ", "OKUMUŞ", "OKUYUP"]));
    expect(inflect("GİTMEK")).toEqual(expect.arrayContaining(["GİT", "GİTTİ", "GİDER", "GİDİŞ"]));
    expect(inflect("BAKMAK")).toEqual(expect.arrayContaining(["BAK", "BAKTI", "BAKAR", "BAKIŞ"]));
  });

  it("süzgeçten ilk geçen aday alınır: gürültü yanlış biçimi öne geçiremez", () => {
    // Süzgeç hem doğru hem yanlış biçimi tanısa bile (gürültü) doğru olan önce gelir.
    const noisy = new Set(["BÖBREĞİ", "BÖBREKİ", "İNSANI", "İNSANİ", "TOPU", "TOBU", "BAKAR", "BAKIR", "GELİR", "GELER", "SAATİ"]);
    const has = (f: string) => noisy.has(f);
    expect(acceptedForms("BÖBREK", has)).toContain("BÖBREĞİ");
    expect(acceptedForms("BÖBREK", has)).not.toContain("BÖBREKİ");
    expect(acceptedForms("İNSAN", has)).toEqual(["İNSANI"]);
    expect(acceptedForms("TOP", has)).toEqual(["TOPU"]);
    expect(acceptedForms("BAKMAK", has)).toContain("BAKAR");
    expect(acceptedForms("BAKMAK", has)).not.toContain("BAKIR");
    expect(acceptedForms("GELMEK", has)).toContain("GELİR");
    expect(acceptedForms("GELMEK", has)).not.toContain("GELER");
    // Uyuma uymayan alıntı: doğal biçim yoksa ikinci aday.
    expect(acceptedForms("SAAT", has)).toEqual(["SAATİ"]);
  });

  it("belirlenimci ve tekil; ünlüsüz girdi boş", () => {
    expect(inflect("KALEM")).toEqual(inflect("KALEM"));
    expect(new Set(inflect("KALEM")).size).toBe(inflect("KALEM").length);
    expect(inflect("BRR")).toEqual([]);
  });
});
