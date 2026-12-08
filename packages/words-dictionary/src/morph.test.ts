import { describe, expect, it } from "vitest";

import { inflect } from "./morph";

describe("çekim üreticisi", () => {
  it("ünlü uyumu ve kaynaştırma: ARABA, OKUL, EV, GÜL", () => {
    expect(inflect("ARABA")).toEqual(expect.arrayContaining(["ARABALAR", "ARABAYI", "ARABAYA", "ARABADA", "ARABADAN", "ARABASI", "ARABANIN", "ARABAYLA"]));
    expect(inflect("OKUL")).toEqual(expect.arrayContaining(["OKULLAR", "OKULU", "OKULA", "OKULDA", "OKULDAN", "OKULUN"]));
    expect(inflect("EV")).toEqual(expect.arrayContaining(["EVLER", "EVİ", "EVE", "EVDE", "EVDEN", "EVİN"]));
    expect(inflect("GÜL")).toEqual(expect.arrayContaining(["GÜLLER", "GÜLÜ", "GÜLDE", "GÜLÜN"]));
  });

  it("sert ünsüzden sonra d → t, c → ç", () => {
    expect(inflect("KİTAP")).toEqual(expect.arrayContaining(["KİTAPTA", "KİTAPTAN", "KİTAPLIK"]));
    expect(inflect("KUŞ")).toEqual(expect.arrayContaining(["KUŞTA", "KUŞTAN"]));
  });

  it("yumuşama ve alıntı uyumu iki biçim üretir (doğrusunu süzgeç seçer)", () => {
    expect(inflect("KİTAP")).toEqual(expect.arrayContaining(["KİTAPI", "KİTABI"]));
    expect(inflect("RENK")).toEqual(expect.arrayContaining(["RENGİ"]));
    expect(inflect("SOKAK")).toEqual(expect.arrayContaining(["SOKAĞI"]));
    expect(inflect("SAAT")).toEqual(expect.arrayContaining(["SAATİ", "SAATI"]));
  });

  it("belirlenimci ve tekil; ünlüsüz girdi boş", () => {
    expect(inflect("KALEM")).toEqual(inflect("KALEM"));
    expect(new Set(inflect("KALEM")).size).toBe(inflect("KALEM").length);
    expect(inflect("BRR")).toEqual([]);
  });
});
