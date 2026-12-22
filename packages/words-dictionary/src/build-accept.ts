import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";

import { normalizeWord } from "@quadro/words-engine";

import { compileDictionary } from "./compile";
import { acceptedForms } from "./morph";
import { parseHunspell } from "./sources/hunspell";
import { parsePlain } from "./sources/plain";

/**
 * Kabul sözlüğü (Wordle modeli, #204): çekirdek liste (elle seçilmiş) + çekirdeğin kurallarla üretilen
 * çekimleri. Bir çekim, süzgeç sözlükte (ör. TDD hunspell-tr) de geçiyorsa alınır; böylece KİTAPI elenir,
 * KİTABI kalır. Süzgeç yalnız evet/hayır için okunur.
 *
 *   tsx src/build-accept.ts --core data/test-words.tr.txt \
 *     --dic local/tdd-hunspell-tr/tr_TR.dic --aff local/tdd-hunspell-tr/tr_TR.aff --out local/kabul.tr.json
 *
 * Süzgecin lisansı (#204) onaylanmadan çıktı `local/` dışına yazılmaz.
 */
const { values } = parseArgs({
  options: {
    core: { type: "string", default: "data/test-words.tr.txt" },
    dic: { type: "string" },
    aff: { type: "string" },
    out: { type: "string" },
    blocklist: { type: "string", default: "data/blocklist.tr.txt" },
    "max-length": { type: "string", default: "7" },
  },
});
const need = (v: string | undefined, name: string) => {
  if (!v) {
    console.error(`--${name} gerekli.`);
    process.exit(2);
  }
  return v;
};

const maxLength = Number(values["max-length"]);
const core = [...new Set(parsePlain(readFileSync(resolve(values.core!), "utf8")).map((c) => normalizeWord(c.raw)).filter((w): w is string => w !== null))];
const filter = new Set(
  parseHunspell(readFileSync(resolve(need(values.dic, "dic")), "utf8"), readFileSync(resolve(need(values.aff, "aff")), "utf8"), { maxLength, stems: "all" })
    .map((c) => normalizeWord(c.raw))
    .filter((w): w is string => w !== null),
);

const forms: string[] = [];
let tried = 0;
for (const word of core) {
  const accepted = acceptedForms(word, (form) => {
    if ([...form].length > maxLength) return false;
    tried++;
    return filter.has(form);
  });
  forms.push(...accepted);
}

const blocklist = new Set(parsePlain(readFileSync(resolve(values.blocklist!), "utf8")).map((c) => normalizeWord(c.raw)).filter((w): w is string => w !== null));
const candidates = [...core, ...forms].map((raw, i) => ({ raw, pos: "noun", flags: [], line: i + 1 }));
const { asset } = compileDictionary(candidates, {
  minLength: 3,
  maxLength,
  includePos: ["noun"],
  blocklist,
  source: { name: "Quadro çekirdek listesi + kurallı çekimler (süzgeç: TDD hunspell-tr)", license: "Quadro; süzgeç MPL-2.0 (#204)" },
});
const out = resolve(need(values.out, "out"));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(asset, null, 1)}\n`);
console.log(`çekirdek ${core.length}, denenen çekim ${tried}, süzgeçten geçen ${forms.length} → ${asset.count} kelime: ${out}`);
