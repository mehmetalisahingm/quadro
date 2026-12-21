import { readFileSync } from "node:fs";
import { parentPort, workerData } from "node:worker_threads";

import { createWeightedSource, loadDictionaryAsset, naivePieceSource, playGame, POLICIES, type GameRecord, type PolicyName } from "@quadro/words-engine";

/** Simülasyon işçisi: verilen tohum aralığını tek bir bot ve kaynakla oynar, kayıtları döndürür. */
type Job = { dictionaryPath: string; policy: PolicyName; source: "naive" | "frequency"; maxMoves: number; minWordLength?: number };
type Chunk = { from: number; to: number };

const job = workerData as Job;
const loaded = loadDictionaryAsset(JSON.parse(readFileSync(job.dictionaryPath, "utf8")));
if (!loaded.ok) throw new Error(`Sözlük dosyası geçersiz: ${loaded.reason}`);
const source = job.source === "frequency" ? createWeightedSource(loaded.asset.letterFrequency) : naivePieceSource;
const policy = POLICIES[job.policy];

parentPort?.on("message", (chunk: Chunk | null) => {
  if (chunk === null) {
    process.exit(0);
  }
  const records: GameRecord[] = [];
  for (let seed = chunk.from; seed < chunk.to; seed++) {
    records.push(playGame({
      seed,
      policy,
      dictionary: loaded.dictionary,
      source,
      maxMoves: job.maxMoves,
      ...(job.minWordLength ? { config: { minWordLength: job.minWordLength } } : {}),
    }));
  }
  parentPort?.postMessage(records);
});
