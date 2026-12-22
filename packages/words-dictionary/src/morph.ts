/**
 * Türkçe çekim üreticisi (#204). Çekirdek listedeki (elle seçilmiş) kelimelerin yaygın eklerini kurallarla
 * üretir: isimlerde çoğul, belirtme, yönelme, bulunma, ayrılma, iyelik (3. tekil), ilgi, vasıta; fiillerde
 * emir, geçmiş ve geniş zaman, -mış, -ış, -ma, -ıp, -maz, -acak.
 *
 * Kurallar: büyük ve küçük ünlü uyumu, kaynaştırma harfleri (y, s, n), sert ünsüzden sonra d → t ve c → ç.
 * Kelimeye bağlı durumlarda her ek için **sıralı adaylar** üretilir; derleyici süzgeçten (gerçek bir sözlük)
 * geçen **ilk** adayı alır. Böylece süzgeçteki gürültü (BÖBREKİ, İNSANİN) yanlış biçimi öne geçiremez:
 * - ünlü uyumuna uyan biçim, uymayandan önce (alıntılar için ikincisi: SAATİ),
 * - yumuşama: tek heceli kelimede yumuşamamış biçim önce (TOPU), çok hecelide yumuşamış önce (KİTABI, BÖBREĞİ),
 * - fiilde geniş zaman: -Ir ve -Ar (gelir, bakar), t → d (gider).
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

const syllables = (word: string) => [...word].filter((l) => VOWELS.has(l)).length;
/** Geniş zamanda -Ir alan tek heceli fiiller (TDK dilbilgisindeki bilinen liste). */
const IR_VERBS = new Set(["AL", "BİL", "BUL", "DUR", "GEL", "GÖR", "KAL", "OL", "ÖL", "SAN", "VAR", "VER", "VUR", "SAN", "DE", "YE"]);

/** İki yönlü (A: a/e) ve dört yönlü (I: ı/i/u/ü) ünlü. */
function vowelA(h: Harmony): string {
  return h === "back" ? "A" : "E";
}
function vowelI(h: Harmony, r: Rounding): string {
  if (h === "back") return r === "rounded" ? "U" : "I";
  return r === "rounded" ? "Ü" : "İ";
}

/**
 * İsim ek kalıpları. Büyük harf yer tutucular: A (a/e), I (ı/i/u/ü), D (d/t), C (c/ç).
 * Parantez içindeki harf yalnız ünlüyle biten kelimeye eklenir: (y)I → ARABAYI ama OKULU.
 * Yapım ekleri (-lı, -lık, -sız, -cı) çıkarıldı: ÇABALIK, ESKİSİZ, KETENCİ gibi garip türetmeler üretiyordu.
 */
export const SUFFIXES = ["lAr", "(y)I", "(y)A", "DA", "DAn", "(s)I", "(n)In", "(y)lA", "lArI", "lArA", "lArDA"] as const;

/** Fiil ekleri (mastar -MAK/-MEK ile biten çekirdek kelimelerin köküne). "" emir kipidir (kök). */
export const VERB_SUFFIXES = ["", "DI", "DIm", "DIn", "DIk", "DIlAr", "mIş", "(y)Iş", "mA", "(y)Ip", "mAz", "(y)AcAk"] as const;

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

function softened(word: string): string | null {
  const letters = [...word];
  const last = letters.at(-1)!;
  const soft = SOFTEN[last];
  if (!soft) return null;
  return letters.slice(0, -1).join("") + (last === "K" && letters.at(-2) === "N" ? "G" : soft);
}

function nounGroups(word: string): string[][] {
  const vowel = lastVowel(word);
  if (!vowel) return [];
  const last = [...word].at(-1)!;
  const endsWithVowel = VOWELS.has(last);
  const natural: Harmony = BACK.has(vowel) ? "back" : "front";
  const rounding: Rounding = "OÖUÜ".includes(vowel) ? "rounded" : "unrounded";
  const soft = softened(word);
  const softFirst = syllables(word) > 1;
  const groups: string[][] = [];
  for (const template of SUFFIXES) {
    const group: string[] = [];
    for (const h of [natural, natural === "back" ? "front" : "back"] as const) {
      const suffix = render(template, endsWithVowel, last, h, rounding);
      const plain = word + suffix;
      if (soft && VOWELS.has([...suffix][0]!)) group.push(...(softFirst ? [soft + suffix, plain] : [plain, soft + suffix]));
      else group.push(plain);
    }
    groups.push([...new Set(group)]);
  }
  return groups;
}

function verbGroups(infinitive: string): string[][] {
  const stem = [...infinitive].slice(0, -3).join("");
  const vowel = lastVowel(stem);
  if (!vowel) return [];
  const last = [...stem].at(-1)!;
  const endsWithVowel = VOWELS.has(last);
  const h: Harmony = BACK.has(vowel) ? "back" : "front";
  const r: Rounding = "OÖUÜ".includes(vowel) ? "rounded" : "unrounded";
  const tToD = last === "T" ? [...stem].slice(0, -1).join("") + "D" : null;
  const groups: string[][] = [];
  for (const template of VERB_SUFFIXES) {
    const suffix = render(template, endsWithVowel, last, h, r);
    // Ünlüyle başlayan ek t → d yumuşatabilir (gitmek → gider, gidiş); yumuşamamış biçim önce (atış, bitiş).
    groups.push(tToD && VOWELS.has([...suffix][0] ?? "") ? [stem + suffix, tToD + suffix] : [stem + suffix]);
  }
  // Geniş zaman: ünlüyle biten kökte yalnız -r (okur); ünsüzle bitende -Ir ya da -Ar, fiile bağlı (gelir, bakar).
  if (endsWithVowel) groups.push([stem + "R"]);
  else {
    // Tek heceli kökler çoğunlukla -Ar alır (bakar, yazar); istisnalar -Ir (gelir, alır). Çok heceli kökler -Ir.
    const irFirst = syllables(stem) > 1 || IR_VERBS.has(stem);
    const forms = (irFirst ? ["Ir", "Ar"] : ["Ar", "Ir"]).flatMap((t) => {
      const suffix = render(t, false, last, h, r);
      return tToD ? [stem + suffix, tToD + suffix] : [stem + suffix];
    });
    groups.push(forms);
  }
  return groups;
}

/**
 * Kelimenin ek grupları: her grup tek bir ekin sıralı adaylarıdır (ilk geçen alınır). Fiilin geniş zaman grubunda
 * -Ir ve -Ar ikisi de doğru olamaz ama hangisinin doğru olduğu fiile bağlı; yine ilk geçen alınır.
 */
export function inflectGroups(word: string): string[][] {
  const isVerb = /(MAK|MEK)$/.test(word) && [...word].length > 4;
  // Mastara isim eki eklenmez (DURMAKA gibi biçimler üretiyordu).
  return isVerb ? verbGroups(word) : nounGroups(word);
}

/** Bütün adaylar düz liste (tekil, sıralı, kelimenin kendisi hariç). */
export function inflect(word: string): string[] {
  const all = new Set(inflectGroups(word).flat());
  all.delete(word);
  return [...all].sort();
}

/** Süzgeçten geçen biçimler: her gruptan en fazla bir (ilk geçen) aday. */
export function acceptedForms(word: string, accepts: (form: string) => boolean): string[] {
  const out = new Set<string>();
  for (const group of inflectGroups(word)) {
    const hit = group.find((form) => form !== word && accepts(form));
    if (hit) out.add(hit);
  }
  return [...out];
}
