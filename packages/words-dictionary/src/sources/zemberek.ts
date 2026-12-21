import type { Candidate } from "./types";

/**
 * Zemberek metin sözlüğü biçimi (ör. `master-dictionary.dict`):
 *
 *   kelime
 *   kelime [P:Adj]
 *   akşam [P:Noun, Time]
 *   abat [P:Adj; A:NoVoicing]
 *
 * `P:` kelime türüdür. Tür yazmayan madde isimdir; yalnız -mak/-mek ile bitiyorsa Zemberek onu
 * fiil mastarı sayar. Aynı kelimenin isim anlamı ayrıca `[P:Noun]` satırıyla verilir
 * (ör. "ekmek", "çakmak"). `##` ile başlayan satırlar yorumdur.
 */
const POS_MAP: Record<string, string> = {
  Noun: "noun",
  Adj: "adj",
  Adv: "adv",
  Verb: "verb",
  Interj: "interj",
  Pron: "pron",
  Num: "num",
  Det: "det",
  Conj: "conj",
  Postp: "postp",
  Ques: "ques",
  Dup: "dup",
  Punc: "punc",
};

export function parseZemberek(text: string): Candidate[] {
  const result: Candidate[] = [];
  text.split(/\r?\n/).forEach((source, index) => {
    const line = source.trim();
    if (line.length === 0 || line.startsWith("##")) return;
    const bracket = line.indexOf("[");
    const raw = (bracket >= 0 ? line.slice(0, bracket) : line).trim();
    const attributes = bracket >= 0 ? line.slice(bracket + 1, line.lastIndexOf("]")) : "";

    const flags: string[] = [];
    let pos: string | null = null;
    for (const part of attributes.split(";")) {
      const [key, value = ""] = part.split(":").map((s) => s.trim());
      if (key === "P") {
        const [main = "", ...subs] = value.split(",").map((s) => s.trim());
        pos = POS_MAP[main] ?? main.toLowerCase();
        if (subs.includes("Prop")) flags.push("proper");
        if (subs.includes("Abbrv")) flags.push("abbreviation");
      }
    }
    if (pos === null) pos = /(mak|mek)$/.test(raw) ? "verb" : "noun";
    // Büyük harfle başlayan madde özel addır (Zemberek özel adları ayrı dosyalarda tutar).
    if (/^\p{Lu}/u.test(raw)) flags.push("proper");
    result.push({ raw, pos, flags, line: index + 1 });
  });
  return result;
}
