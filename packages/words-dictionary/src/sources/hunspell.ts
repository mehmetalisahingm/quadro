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
 * da geçiyorsa** aday sayılır (`attestedStemsOnly`). Ekli biçimlerin hepsi adaydır; uzunluk sınırı
 * belleği korumak için okurken uygulanır.
 */
export type HunspellOptions = {
  /** Bundan uzun biçimler hiç üretilmez (bellek). Derleyici ayrıca kendi sınırını uygular. */
  readonly maxLength: number;
  /** Ekli biçim üretilsin mi (çekimler: KİTAPLAR, GELDİ). Kapalıysa yalnız doğrulanmış kökler. */
  readonly expand?: boolean;
  /** Kök tek başına yalnız başka bir biçim olarak da geçiyorsa alınır. Varsayılan açık. */
  readonly attestedStemsOnly?: boolean;
};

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
  const attestedOnly = options.attestedStemsOnly ?? true;
  const lines = dic.split(/\r?\n/);
  const stems: { word: string; line: number }[] = [];
  const forms = new Map<string, number>();

  lines.forEach((source, index) => {
    if (index === 0 || source.trim().length === 0) return; // İlk satır madde sayısı.
    const slash = source.indexOf("/");
    const word = lower((slash >= 0 ? source.slice(0, slash) : source).trim());
    if (word.length === 0) return;
    stems.push({ word, line: index + 1 });
    if (slash < 0) return;
    for (const flag of source.slice(slash + 1).trim().split(",")) {
      for (const rule of rules.get(flag) ?? []) {
        const base = rule.strip && word.endsWith(rule.strip) ? word.slice(0, -rule.strip.length) : word;
        const form = base + rule.add;
        if (length(form) <= options.maxLength && !forms.has(form)) forms.set(form, index + 1);
      }
    }
  });

  const result: Candidate[] = [];
  for (const { word, line } of stems) {
    if (attestedOnly && !forms.has(word)) continue;
    result.push({ raw: word, pos: "noun", flags: [], line });
  }
  if (expand) for (const [form, line] of forms) result.push({ raw: form, pos: "noun", flags: [], line });
  return result;
}
