import { GAME_CONSTANTS, type Attempt, type GameSnapshot, type Puzzle } from "@/features/game/contracts";
import { clearSelection, createInitialSnapshot, submitSelection, toggleWord } from "@/features/game/engine";
import type { SpecialMode } from "@/features/game/specialEnergy";
import { bombTotals, riskTimeline, type RiskPlay } from "@/features/game/specialModes";

/**
 * İstemcinin gönderdiği kanıt. Yeni kurallar (#173): Risk'te her tahminin kararı (`plays`), Bomba'da
 * soğutma anı (`cooledAt`, anahtar bulunmalı; kullanılmadıysa null). Eski istemcilerin biçimi
 * (`wagers`; `cooledAt` olmadan `bombId`) geçiş süresince eski kurallarla doğrulanır.
 */
type SpecialProof = { mode: SpecialMode; wagers?: unknown; plays?: unknown; bombId?: unknown; cooledAt?: unknown };
type Verified = { result: "won" | "lost"; attemptCount: number; mistakesUsed: number; activeSeconds: number };

const STANCES = new Set(["safe", "bold", "legend"]);

function parsePlays(value: unknown, attempts: number): RiskPlay[] | null {
  if (!Array.isArray(value) || value.length !== attempts) return null;
  const plays: RiskPlay[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const { stance, tier } = item as { stance?: unknown; tier?: unknown };
    if (typeof stance !== "string" || !STANCES.has(stance)) return null;
    if (stance === "legend" ? !(tier === 1 || tier === 2 || tier === 3 || tier === 4) : tier !== null) return null;
    plays.push({ stance: stance as RiskPlay["stance"], tier: tier as RiskPlay["tier"] });
  }
  return plays;
}

/**
 * Sunucunun yüklediği tahtada oyunu baştan oynatır. Oyun bittikten sonra yapılmış tahmin, kurala
 * aykırı karar ya da iddiayla uyuşmayan sonuç reddedilir. Erken bitişler (Risk'te puanın sıfırlanması,
 * Bomba'da ek hatalar) dahildir.
 */
export function verifySpecialFinishedSnapshot(puzzle: Puzzle, input: unknown, proof: SpecialProof): Verified | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const claim = input as Partial<GameSnapshot>;
  if (claim.schemaVersion !== 1 || claim.puzzleId !== puzzle.id || claim.puzzleRevision !== puzzle.revision || claim.dayKey !== puzzle.date || !Array.isArray(claim.attempts) || claim.attempts.length < 1 || claim.attempts.length > 7 || !Array.isArray(claim.solvedGroupIds) || !Number.isInteger(claim.mistakesRemaining) || !Number.isInteger(claim.activeSeconds) || (claim.activeSeconds ?? -1) < 0 || (claim.activeSeconds ?? 0) > 604800) return null;
  const turns = claim.attempts.length;
  const ids = new Set(puzzle.groups.flatMap((group) => group.words.map((word) => word.id)));

  // Kuralların hangi sürümü: yeni alanlar varsa yeni kurallar, yoksa eski istemci.
  const plays = proof.mode === "risk" && proof.plays !== undefined ? parsePlays(proof.plays, turns) : null;
  if (proof.mode === "risk" && proof.plays !== undefined && !plays) return null;
  const legacyRisk = proof.mode === "risk" && !plays;
  if (legacyRisk && (!Array.isArray(proof.wagers) || proof.wagers.length !== turns)) return null;

  if (proof.mode === "bomb" && (typeof proof.bombId !== "string" || !ids.has(proof.bombId))) return null;
  const fuseRules = proof.mode === "bomb" && "cooledAt" in proof;
  const cooledAt = fuseRules ? proof.cooledAt : null;
  if (fuseRules && cooledAt !== null && (!Number.isInteger(cooledAt) || (cooledAt as number) < 0 || (cooledAt as number) >= turns)) return null;

  let state = createInitialSnapshot(puzzle, { random: () => 0.5 });
  let balance = 100;
  let extra = 0;

  /** Bu andaki durumda oyun sürüyor mu ve kaç hata hakkı kaldı (mod kurallarıyla). */
  const status = (snapshot: GameSnapshot): { alive: boolean; remaining: number } => {
    if (plays) {
      const pot = riskTimeline(puzzle, snapshot.attempts, plays.slice(0, snapshot.attempts.length)).at(-1)?.pot ?? 100;
      return { alive: snapshot.status === "playing" && pot > 0, remaining: snapshot.mistakesRemaining };
    }
    if (fuseRules) {
      const used = cooledAt !== null && (cooledAt as number) <= snapshot.attempts.length ? (cooledAt as number) : null;
      const remaining = bombTotals(puzzle, snapshot, proof.bombId as string, used).remaining;
      return { alive: snapshot.status === "playing" && remaining > 0, remaining };
    }
    const remaining = Math.max(0, snapshot.mistakesRemaining - extra);
    return { alive: snapshot.status === "playing" && balance > 0 && remaining > 0, remaining };
  };

  for (let index = 0; index < turns; index++) {
    const attempt = claim.attempts[index] as Partial<Attempt>;
    if (!attempt || typeof attempt !== "object" || attempt.id !== `a${index + 1}` || !Array.isArray(attempt.wordIds) || attempt.wordIds.length !== 4 || !attempt.wordIds.every((id) => typeof id === "string") || new Set(attempt.wordIds).size !== 4) return null;
    if (!status(state).alive) return null;
    // Efsane yalnız önceki tahmin doğruysa seçilebilir.
    if (plays?.[index]?.stance === "legend" && state.attempts.at(-1)?.verdict !== "correct") return null;
    let wager = 0;
    if (legacyRisk) {
      wager = (proof.wagers as unknown[])[index] as number;
      if (!Number.isInteger(wager) || wager < 1 || wager > balance) return null;
    }
    state = clearSelection(state);
    for (const id of attempt.wordIds) state = toggleWord(puzzle, state, id);
    if (state.selectedWordIds.length !== 4) return null;
    const result = submitSelection(puzzle, state);
    if (result.outcome.verdict !== attempt.verdict || result.snapshot.attempts.length !== index + 1) return null;
    state = result.snapshot;
    if (legacyRisk) balance += attempt.verdict === "correct" ? wager : -wager;
    if (proof.mode === "bomb" && !fuseRules && attempt.verdict !== "correct" && attempt.wordIds.includes(proof.bombId as string)) extra++;
  }

  const end = status(state);
  if (end.alive) return null;
  if (claim.status !== state.status || claim.mistakesRemaining !== state.mistakesRemaining || state.solvedGroupIds.length !== claim.solvedGroupIds.length || state.solvedGroupIds.some((id, i) => id !== claim.solvedGroupIds![i])) return null;
  return { result: state.status === "won" && end.remaining > 0 ? "won" : "lost", attemptCount: state.attempts.length, mistakesUsed: GAME_CONSTANTS.maxMistakes - end.remaining, activeSeconds: claim.activeSeconds! };
}
