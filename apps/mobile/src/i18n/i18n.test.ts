import { describe, expect, it } from "vitest";
import { createTranslator, LOCALES, placeholders, resolveLocale, type MessageKey } from "./index";
import { shareMessage } from "./share";

const keys = Object.keys(LOCALES.tr) as MessageKey[];

describe("çeviri tabloları", () => {
  it("iki dilde aynı anahtarlar var ve hiçbir metin boş değil", () => {
    expect(Object.keys(LOCALES.en).sort()).toEqual([...keys].sort());
    for (const messages of Object.values(LOCALES)) {
      for (const key of keys) expect(messages[key].trim(), key).not.toBe("");
    }
  });

  it.each(keys)("%s: yer tutucular iki dilde aynı", (key) => {
    expect(placeholders(LOCALES.en[key])).toEqual(placeholders(LOCALES.tr[key]));
  });

  it("çoğul metinler tam iki biçimli ve her biçim aynı yer tutucuları taşır", () => {
    for (const messages of Object.values(LOCALES)) {
      for (const key of keys.filter((k) => messages[k].includes("|"))) {
        const forms = messages[key].split("|");
        expect(forms, key).toHaveLength(2);
        expect(placeholders(forms[0]!), key).toEqual(placeholders(forms[1]!));
        expect(placeholders(messages[key]), key).toContain("count");
      }
    }
  });
});

describe("çevirmen", () => {
  it("count değerine göre tekil ya da çoğul seçer", () => {
    const en = createTranslator("en");
    expect(en("gainWords", { count: 1 })).toBe("1 word");
    expect(en("gainWords", { count: 3 })).toBe("3 words");
    expect(createTranslator("tr")("gainWords", { count: 3 })).toBe("3 kelime");
  });

  it("tekrarlanan yer tutucunun hepsini doldurur, eksik parametreyi görünür bırakır", () => {
    const t = createTranslator("tr");
    expect(t("boardLabel", { size: 8 })).toBe("8 satır 8 sütunluk tahta");
    expect(t("bestLabel")).toBe("Rekor {best}");
  });

  it("öğretici en kısa kelime uzunluğunu parametreden alır", () => {
    expect(createTranslator("tr")("tutorial", { min: 3 })).toContain("en az 3 harflik");
    expect(createTranslator("en")("tutorial", { min: 3 })).toContain("at least 3 letters");
  });
});

describe("dil seçimi", () => {
  it("açık tercih cihaz dilini ezer", () => {
    expect(resolveLocale("en", "tr")).toBe("en");
    expect(resolveLocale("tr", "en")).toBe("tr");
  });

  it("cihaz dili Türkçe değilse ya da bilinmiyorsa İngilizce", () => {
    expect(resolveLocale("system", "tr")).toBe("tr");
    expect(resolveLocale("system", "TR-tr")).toBe("tr");
    expect(resolveLocale("system", "de")).toBe("en");
    expect(resolveLocale("system", null)).toBe("en");
  });
});

describe("paylaşım", () => {
  it("iki dilde yalnız sayıları paylaşır", () => {
    expect(shareMessage(createTranslator("tr"), 120, 5, 6)).toBe("Quadro Words · 120 puan · 5 kelime · en uzun kelime 6 harf\nplayquadro.com.tr");
    expect(shareMessage(createTranslator("en"), 120, 5, 6)).toBe("Quadro Words · 120 points · 5 words · longest word 6 letters\nplayquadro.com.tr");
  });

  it("kelime yoksa en uzun kelime yazılmaz", () => {
    expect(shareMessage(createTranslator("tr"), 0, 0, 0)).toBe("Quadro Words · 0 puan · 0 kelime\nplayquadro.com.tr");
  });
});
