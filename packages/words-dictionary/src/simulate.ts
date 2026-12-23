import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { Worker } from "node:worker_threads";

import { summarize, type GameRecord, type PolicyName, type Summary } from "@quadro/words-engine";

/**
 * #206 simülasyon düzeneği. Örnek:
 *   tsx src/simulate.ts --dictionary local/zemberek.tr.json --seeds 10000 \
 *     --policies random,greedy,builder --sources naive,frequency,word --modes classic,abilities --out local/sim.json
 *
 * Her (kaynak, bot) ikilisi için tohumlar 250'lik parçalar hâlinde işçilere dağıtılır. Sonuç:
 * ilk N hamlede doğal oyun sonu oranı (makul bot için hedef < %1), hamle/skor dağılımı, süre.
 */
const { values } = parseArgs({
  options: {
    dictionary: { type: "string" },
    seeds: { type: "string", default: "10000" },
    start: { type: "string", default: "1" },
    policies: { type: "string", default: "random,greedy,builder" },
    sources: { type: "string", default: "naive,frequency" },
    modes: { type: "string", default: "classic" },
    "max-moves": { type: "string", default: "300" },
    early: { type: "string", default: "20" },
    "min-word-length": { type: "string" },
    workers: { type: "string" },
    out: { type: "string" },
  },
});

if (!values.dictionary) {
  console.error("--dictionary gerekli (derlenmiş sözlük dosyası).");
  process.exit(2);
}
const dictionaryPath = resolve(values.dictionary);
const seeds = Number(values.seeds);
const start = Number(values.start);
const maxMoves = Number(values["max-moves"]);
const early = Number(values.early);
const workerCount = Number(values.workers ?? Math.max(1, Math.min(16, availableParallelism() - 2)));
const policies = (values.policies ?? "").split(",").filter(Boolean) as PolicyName[];
const sources = (values.sources ?? "").split(",").filter(Boolean) as ("naive" | "frequency" | "word")[];
const modes = (values.modes ?? "").split(",").filter(Boolean) as ("classic" | "abilities")[];
const minWordLength = values["min-word-length"] ? Number(values["min-word-length"]) : undefined;
const CHUNK = 250;

async function run(policy: PolicyName, source: "naive" | "frequency" | "word", mode: "classic" | "abilities"): Promise<{ records: GameRecord[]; seconds: number }> {
  const began = Date.now();
  const chunks: { from: number; to: number }[] = [];
  for (let from = start; from < start + seeds; from += CHUNK) chunks.push({ from, to: Math.min(start + seeds, from + CHUNK) });
  const records: GameRecord[] = [];
  await Promise.all(
    Array.from({ length: Math.min(workerCount, chunks.length) }, () =>
      new Promise<void>((done, fail) => {
        const worker = new Worker(new URL("./sim-worker.ts", import.meta.url), {
          execArgv: ["--import", "tsx"],
          workerData: { dictionaryPath, policy, source, mode, maxMoves, minWordLength },
        });
        const next = () => worker.postMessage(chunks.shift() ?? null);
        worker.on("message", (batch: GameRecord[]) => {
          records.push(...batch);
          next();
        });
        worker.on("error", fail);
        worker.on("exit", () => done());
        next();
      }),
    ),
  );
  records.sort((a, b) => a.seed - b.seed);
  return { records, seconds: (Date.now() - began) / 1000 };
}

const results: { policy: PolicyName; source: string; mode: string; seconds: number; summary: Summary }[] = [];
for (const source of sources) {
  for (const mode of modes) for (const policy of policies) {
    const { records, seconds } = await run(policy, source, mode);
    const summary = summarize(records, early);
    results.push({ policy, source, mode, seconds, summary });
    const a = summary.abilities;
    const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
    console.log(
      `${source.padEnd(9)} ${mode.padEnd(9)} ${policy.padEnd(8)} oyun ${summary.games}  ilk ${early} hamlede bitiş ${pct(summary.earlyGameOverRate)} (${summary.earlyGameOvers})` +
        `  hamle p10/p50/p90 ${summary.moves.p10}/${summary.moves.p50}/${summary.moves.p90}` +
        `  skor ort ${summary.score.mean}  kelime/oyun ${summary.wordsPerGame}` +
        (a ? `  döndürme ${a.rotations} karıştırma ${a.shuffles} altın ${a.goldWords} joker ${a.jokers}` : "") +
        `  ${seconds.toFixed(1)} sn`,
    );
  }
}
if (values.out) {
  writeFileSync(resolve(values.out), `${JSON.stringify({ dictionary: dictionaryPath, seeds, modes, start, maxMoves, early, minWordLength, workers: workerCount, results }, null, 2)}\n`);
}
