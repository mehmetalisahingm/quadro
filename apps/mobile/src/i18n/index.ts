import { en } from "./en";
import { tr, type MessageKey, type Messages } from "./tr";

export type { MessageKey } from "./tr";

/** Arayüz dilleri. Oyun sözlüğünün dili ayrıdır (#204, #216). */
export type Locale = "tr" | "en";
/** Kullanıcı tercihi: cihaz dili ya da sabit bir dil. */
export type LocalePreference = "system" | Locale;

export const LOCALES: Readonly<Record<Locale, Messages>> = { tr, en };
export const LOCALE_PREFERENCES: readonly LocalePreference[] = ["system", "tr", "en"];

/**
 * Tercih ve cihaz dilinden arayüz dili. Cihaz Türkçe değilse İngilizce: Türkçe bilmeyen bir
 * oyuncu için İngilizce, Türkçe arayüzden daha iyi bir varsayılandır.
 */
export function resolveLocale(preference: LocalePreference, deviceLanguage: string | null | undefined): Locale {
  if (preference !== "system") return preference;
  return deviceLanguage?.toLowerCase().startsWith("tr") ? "tr" : "en";
}

export type Params = Readonly<Record<string, string | number>>;
export type Translate = (key: MessageKey, params?: Params) => string;

/**
 * Çevirmen: `{ad}` yer tutucularını doldurur. Metin `tekil|çoğul` ise `count` parametresine göre
 * seçer (count === 1 → tekil). Eksik parametre metinde olduğu gibi kalır; böylece hata görünür olur.
 */
export function createTranslator(locale: Locale): Translate {
  const messages = LOCALES[locale];
  return (key, params = {}) => {
    let text = messages[key];
    if (text.includes("|")) {
      const [singular = "", plural = singular] = text.split("|");
      text = params.count === 1 ? singular : plural;
    }
    return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
  };
}

/** Bir metindeki yer tutucu adları (test ve denetim için). */
export function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))].sort();
}
