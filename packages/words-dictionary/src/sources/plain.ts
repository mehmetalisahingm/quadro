import type { Candidate } from "./types";

/**
 * Düz liste: her satıra bir kelime ya da boşlukla ayrılmış kelimeler; `#` sonrası yorum.
 * Tür bilgisi yoktur, hepsi isim sayılır. Projenin kendi test listesi ve editoryal yasak listesi
 * bu biçimdedir.
 */
export function parsePlain(text: string): Candidate[] {
  const result: Candidate[] = [];
  text.split(/\r?\n/).forEach((source, index) => {
    const content = source.split("#")[0]!.trim();
    if (content.length === 0) return;
    for (const raw of content.split(/\s+/)) result.push({ raw, pos: "noun", flags: [], line: index + 1 });
  });
  return result;
}
