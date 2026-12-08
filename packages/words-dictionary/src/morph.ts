/**
 * Türkçe çekim üreticisi (#204). Çekirdek listedeki (elle seçilmiş) kelimelerin yaygın eklerini kurallarla
 * üretir: çoğul, belirtme, yönelme, bulunma, ayrılma, iyelik (3. tekil), ilgi, vasıta ve birkaç yapım eki.
 *
 * Kurallar: büyük ve küçük ünlü uyumu, kaynaştırma harfleri (y, s, n), sert ünsüzden sonra d → t ve c → ç.
 * Kelimeye bağlı olan iki durumda **iki biçim birden** üretilir, doğrusunu süzgeç (gerçek bir sözlük) seçer:
 * - ünsüz yumuşaması: KİTAP + I → KİTAPI ve KİTABI,
 * - ünlü uyumuna uymayan alıntılar: SAAT + I → SAATI ve SAATİ.
 * Ünlü düşmesi (AĞIZ → AĞZI) üretilmez; süzgeçten geçemeyen biçim zaten oyuna girmez.
 */
const BACK = new Set([..."AIOU"]);
const VOWELS = new Set([..."AEIİOÖUÜ"]);
/** Fıstıkçı şahap: bu ünsüzlerden sonra d → t, c → ç. */
const VOICELESS = new Set([..."FSTKÇŞHP"]);
const SOFTEN: Readonly<Record<string, string>> = { P: "B", Ç: "C", T: "D", K: "Ğ" };

type Harmony = "back" | "front";
type Rounding = "rounded" | "unrounded";

function lastVowel(word: string): string | undefined {
  const letters = [...word];
  for (let i = letters.length - 1; i >= 0; i--) if (VOWELS.has(letters[i]!)) return letters[i];
  return undefined;
}

/** İki yönlü (A: a/e) ve dört yönlü (I: ı/i/u/ü) ünlü. */
function vowelA(h: Harmony): string {
  return h === "back" ? "A" : "E";
}
function vowelI(h: Harmony, r: Rounding): string {
  if (h === "back") return r === "rounded" ? "U" : "I";
  return r === "rounded" ? "Ü" : "İ";
}

/**
 * Ek kalıpları. Büyük harf yer tutucular: A (a/e), I (ı/i/u/ü), D (d/t), C (c/ç).
 * Parantez içindeki harf yalnız ünlüyle biten kelimeye eklenir: (Y)I → ARABAYI ama OKULU.
 */
// "-sız" ve "-cı" çıkarıldı: ESKİSİZ, KETENCİ gibi garip türetmeler üretiyordu (Utku: "alakasız kelimeler").
export const SUFFIXES = ["lAr", "(y)I", "(y)A", "DA", "DAn", "(s)I", "(n)In", "(y)lA", "lI", "lIk", "lArI", "lArA", "lArDA"] as const;

function render(template: string, endsWithVowel: boolean, lastLetter: string, h: Harmony, r: Rounding): string {
  let out = "";
  let previous = lastLetter;
  const pattern = template.replace(/\((.)\)/, (_, buffer: string) => (endsWithVowel ? buffer : ""));
  for (const ch of pattern) {
    let letter: string;
    if (ch === "A") letter = vowelA(h);
    else if (ch === "I") letter = vowelI(h, r);
    else if (ch === "D") letter = VOICELESS.has(previous) ? "T" : "D";
    else if (ch === "C") letter = VOICELESS.has(previous) ? "Ç" : "C";
    else letter = ch.toLocaleUpperCase("tr-TR");
    out += letter;
    previous = letter;
  }
  return out;
}

/** Bir kelimenin aday çekimleri (kelimenin kendisi hariç). Sonuç tekil ve belirlenimci sıralı. */
export function inflect(word: string): string[] {
  const vowel = lastVowel(word);
  if (!vowel) return [];
  const letters = [...word];
  const last = letters.at(-1)!;
  const endsWithVowel = VOWELS.has(last);
  const natural: Harmony = BACK.has(vowel) ? "back" : "front";
  const rounding: Rounding = "OÖUÜ".includes(vowel) ? "rounded" : "unrounded";
  const harmonies: Harmony[] = [natural, natural === "back" ? "front" : "back"];
  const out = new Set<string>();
  for (const template of SUFFIXES) {
    for (const h of harmonies) {
      const suffix = render(template, endsWithVowel, last, h, rounding);
      out.add(word + suffix);
      // Ünlüyle başlayan ek, sert ünsüzü yumuşatabilir (kelimeye bağlı): iki biçim de aday.
      const soft = SOFTEN[last];
      if (soft && VOWELS.has([...suffix][0]!)) {
        const base = last === "K" && letters.at(-2) === "N" ? letters.slice(0, -1).join("") + "G" : letters.slice(0, -1).join("") + soft;
        out.add(base + suffix);
      }
    }
  }
  return [...out].sort();
}
