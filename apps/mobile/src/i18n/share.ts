import type { Translate } from "./index";

/** Spoilersız paylaşım metni: kelimelerin kendisi değil, yalnız sayılar. */
export function shareMessage(t: Translate, score: number, words: number, longestWord: number): string {
  const longest = longestWord > 0 ? t("shareLongest", { length: longestWord }) : "";
  return `${t("shareText", { score, words })}${longest}\nplayquadro.com.tr`;
}
