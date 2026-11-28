import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";

import { normalizeWord } from "@quadro/words-engine";

import { compileDictionary, DEFAULT_POS } from "./compile";
import { parsePlain } from "./sources/plain";
import { parseZemberek } from "./sources/zemberek";

/**
 * Kullanım:
 *   tsx src/cli.ts --source zemberek --input <master-dictionary.dict> --name Zemberek \
 *     --license "Apache-2.0" --revision <commit> --out local/zemberek.tr.json
 *
 * Lisanslı kaynakların çıktısı `local/` altına yazılır ve git'e girmez; dağıtım izni sahip ve
 * hukuki görüşle onaylanmadan uygulamaya eklenmez (#204).
 */
const { values } = parseArgs({
  options: {
    source: { type: "string" },
    input: { type: "string" },
    out: { type: "string" },
    name: { type: "string" },
    license: { type: "string" },
    url: { type: "string" },
    revision: { type: "string" },
    "min-length": { type: "string", default: "4" },
    "max-length": { type: "string", default: "7" },
    pos: { type: "string", default: DEFAULT_POS.join(",") },
    blocklist: { type: "string", default: "data/blocklist.tr.txt" },
    report: { type: "string" },
  },
});

function required(name: keyof typeof values): string {
  const value = values[name];
  if (typeof value !== "string" || value.length === 0) {
    console.error(`--${name} gerekli.`);
    process.exit(2);
  }
  return value;
}

const sourceKind = required("source");
const text = readFileSync(resolve(required("input")), "utf8");
const candidates = sourceKind === "zemberek" ? parseZemberek(text) : sourceKind === "plain" ? parsePlain(text) : null;
if (!candidates) {
  console.error(`Bilinmeyen kaynak: ${sourceKind} (zemberek | plain)`);
  process.exit(2);
}

const blocklist = new Set(
  parsePlain(readFileSync(resolve(values.blocklist ?? "data/blocklist.tr.txt"), "utf8"))
    .map((c) => normalizeWord(c.raw))
    .filter((w): w is string => w !== null),
);

const { asset, report } = compileDictionary(candidates, {
  minLength: Number(values["min-length"]),
  maxLength: Number(values["max-length"]),
  includePos: (values.pos ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  blocklist,
  source: {
    name: required("name"),
    license: required("license"),
    ...(values.url ? { url: values.url } : {}),
    ...(values.revision ? { revision: values.revision } : {}),
  },
});

const out = resolve(required("out"));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(asset, null, 1)}\n`);
if (values.report) writeFileSync(resolve(values.report), `${JSON.stringify(report, null, 2)}\n`);

console.log(`${asset.count} kelime → ${out}`);
console.log(`aday ${report.candidates}, red: ${Object.entries(report.rejected).filter(([, n]) => n > 0).map(([r, n]) => `${r} ${n}`).join(", ") || "yok"}`);
