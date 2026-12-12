import { readFileSync } from "node:fs";
import { parentPort, workerData } from "node:worker_threads";

import { createWeightedSource, createWordSource, loadDictionaryAsset, naivePieceSource, playGame, POLICIES, type GameRecord, type PolicyName } from "@quadro/words-engine";

/** Simülasyon işçisi: verilen tohum aralığını tek bir bot ve kaynakla oynar, kayıtları döndürür. */
/** `word`: oyundaki kelime üreticisi (#206), mobilin GENERATOR_OPTIONS ayarıyla. */
type SourceName = "naive" | "frequency" | "word";
/** `classic`: #215 güçleri kapalı; `abilities`: güçler açık ve bot onları kullanır. */
type Mode = "classic" | "abilities";
type Job = { dictionaryPath: string; policy: PolicyName; source: SourceName; mode: Mode; maxMoves: number; minWordLength?: number };
type Chunk = { from: number; to: number };

const job = workerData as Job;
const loaded = loadDictionaryAsset(JSON.parse(readFileSync(job.dictionaryPath, "utf8")));
if (!loaded.ok) throw new Error(`Sözlük dosyası geçersiz: ${loaded.reason}`);
// apps/mobile/src/game/dictionary.ts GENERATOR_OPTIONS ile aynı tutulmalı.
const GENERATOR_OPTIONS = { completeRate: 0.25, partnerRate: 0.25, randomRate: 0.25 } as const;
const source =
  job.source === "word"
    ? createWordSource(loaded.asset.words.split("\n").filter(Boolean), { ...GENERATOR_OPTIONS, letterWeights: loaded.asset.letterFrequency })
    : job.source === "frequency"
      ? createWeightedSource(loaded.asset.letterFrequency)
      : naivePieceSource;
const CLASSIC = { allowRotation: false, maxShuffles: 0, goldRate: 0, jokerRate: 0 } as const;
const config = { ...(job.mode === "classic" ? CLASSIC : {}), ...(job.minWordLength ? { minWordLength: job.minWordLength } : {}) };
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
      config,
      abilities: job.mode === "abilities",
    }));
  }
  parentPort?.postMessage(records);
});
