import type { Candidate } from "./types";

/**
 * Hunspell sözlüğü (`.dic` + `.aff`) okuyucusu (#204). TDD hunspell-tr gibi yazım denetimi sözlükleri
 * için yazıldı; dosyalar `local/` altında durur ve lisans onayı olmadan depoya girmez.
 *
 * Biçim: `.dic` ilk satırda madde sayısı, sonra `kök/işaret,işaret`. `.aff` içinde `FLAG num` ve
 * `SFX <işaret> <sil> <ekle> <koşul>` kuralları. TDD sözlüğünde her işaret tek bir ek dizgesidir
 * (`SFX 4 0 şada .` → kök + "şada").
 *
 * Yazım denetimi sözlüğünde "kök" her zaman kelime değildir: sıkıştırmadan kalan parçalar olur
 * (`yatm/…` → yatma, yatmak). Bu yüzden kök tek başına ancak **başka bir maddenin ek almış hâli olarak
 * da geçiyorsa** ya da yeterince ek alıp Türkçe bir kelime sonuyla bitiyorsa aday sayılır (`stems`). Ekli biçimlerin hepsi adaydır; uzunluk sınırı
 * belleği korumak için okurken uygulanır.
 */
export type HunspellOptions = {
  /** Bundan uzun biçimler hiç üretilmez (bellek). Derleyici ayrıca kendi sınırını uygular. */
  readonly maxLength: number;
  /** Ekli biçim üretilsin mi (çekimler: KİTAPLAR, GELDİ). Kapalıysa yalnız doğrulanmış kökler. */
  readonly expand?: boolean;
  /**
   * Kök hangi koşulla tek başına kelime sayılır:
   * - "attested": yalnız başka bir maddenin ek almış hâli olarak da geçiyorsa,
   * - "plausible" (varsayılan): ya öyleyse ya da en az `minFlags` ek alıyor ve Türkçe bir kelime sonuyla
   *   bitiyorsa. BANYO, UYKU, KARGO gibi yaygın kökler başka biçim olarak geçmediği için "attested" ile düşüyordu.
   * - "all": hepsi.
   */
  readonly stems?: "attested" | "plausible" | "all";
  readonly minFlags?: number;
};

const VOWELS = new Set([..."aeıioöuü"]);
/**
 * Türkçede kelime sonunda görülen ünsüz ikilileri (kurt, dost, renk, film, harf…). Sıkıştırma parçası
 * kökler çoğunlukla başka ikililerle biter: yatm, getr, topç, zorl, gözl.
 */
const FINAL_CLUSTERS = new Set(["rt", "st", "nk", "rk", "lk", "nç", "rs", "ks", "lt", "nt", "rp", "rç", "lp", "lç", "ft", "şt", "ht", "pt", "kt", "rd", "ns", "lm", "rf", "rn", "ng", "rz", "rm", "nd", "lf", "rş", "ls"]);

export function plausibleEnding(word: string): boolean {
  const letters = [...word];
  const last = letters.at(-1);
  const prev = letters.at(-2);
  if (!last || !prev) return false;
  if (VOWELS.has(last) || VOWELS.has(prev)) return true;
  return FINAL_CLUSTERS.has(prev + last);
}

type Rule = { readonly strip: string; readonly add: string };

export function parseAffixes(aff: string): Map<string, Rule[]> {
  const rules = new Map<string, Rule[]>();
  for (const line of aff.split(/\r?\n/)) {
    const m = /^SFX\s+(\S+)\s+(\S+)\s+(\S+)/.exec(line);
    // Başlık satırı: `SFX <işaret> Y|N <sayı>`; kural satırı: `SFX <işaret> <sil> <ekle> <koşul>`.
    if (!m || m[2] === "Y" || m[2] === "N") continue;
    const flag = m[1]!;
    const strip = m[2] === "0" ? "" : m[2]!;
    const add = m[3] === "0" ? "" : m[3]!.split("/")[0]!;
    const list = rules.get(flag) ?? [];
    list.push({ strip, add });
    rules.set(flag, list);
  }
  return rules;
}

const lower = (text: string) => text.toLocaleLowerCase("tr-TR");
const length = (text: string) => [...text].length;

export function parseHunspell(dic: string, aff: string, options: HunspellOptions): Candidate[] {
  const rules = parseAffixes(aff);
  const expand = options.expand ?? true;
  const policy = options.stems ?? "plausible";
  const minFlags = options.minFlags ?? 3;
  const lines = dic.split(/\r?\n/);
  const stems: { word: string; line: number; flags: number }[] = [];
  const forms = new Map<string, number>();

  lines.forEach((source, index) => {
    if (index === 0 || source.trim().length === 0) return; // İlk satır madde sayısı.
    const slash = source.indexOf("/");
    const word = lower((slash >= 0 ? source.slice(0, slash) : source).trim());
    if (word.length === 0) return;
    const flags = slash < 0 ? [] : source.slice(slash + 1).trim().split(",");
    stems.push({ word, line: index + 1, flags: flags.length });
    for (const flag of flags) {
      for (const rule of rules.get(flag) ?? []) {
        const base = rule.strip && word.endsWith(rule.strip) ? word.slice(0, -rule.strip.length) : word;
        const form = base + rule.add;
        if (length(form) <= options.maxLength && !forms.has(form)) forms.set(form, index + 1);
      }
    }
  });

  const result: Candidate[] = [];
  for (const { word, line, flags } of stems) {
    const attested = forms.has(word);
    const keep = policy === "all" || attested || (policy === "plausible" && flags >= minFlags && plausibleEnding(word));
    if (!keep) continue;
    result.push({ raw: word, pos: "noun", flags: [], line });
  }
  if (expand) for (const [form, line] of forms) result.push({ raw: form, pos: "noun", flags: [], line });
  return result;
}
