import { getLocales } from "expo-localization";

/** Cihazın birincil dil kodu (ör. "tr", "en"). Okunamazsa null; uygulama İngilizceye düşer. */
export function deviceLanguage(): string | null {
  try {
    return getLocales()[0]?.languageCode ?? null;
  } catch {
    return null;
  }
}
