import { describe, expect, it } from "vitest";
import { standardPuzzle } from "@/features/game/fixtures";
import { clearSelection, createInitialSnapshot, submitSelection, toggleWord } from "@/features/game/engine";
import type { GameSnapshot } from "@/features/game/contracts";
import { BOMB_FUSE, bombFor } from "@/features/game/specialModes";
import { verifySpecialFinishedSnapshot } from "./verifySpecial";
const initial = () => createInitialSnapshot(standardPuzzle, { random: () => .5 });
function guess(state: GameSnapshot, words: string[]) { state = clearSelection(state); for (const word of words) state = toggleWord(standardPuzzle, state, word); return submitSelection(standardPuzzle, state).snapshot; }
const g = standardPuzzle.groups;
/** Her gruptan bir kelime: her zaman yanlış ve tekrarı olmayan tahminler. */
const wrong = (n: number, include?: string) => [include ?? g[0]!.words[n]!.id, g[1]!.words[n]!.id, g[2]!.words[n]!.id, g[3]!.words[n]!.id];
const solve = (state: GameSnapshot, index: number) => guess(state, g[index]!.words.map(word => word.id));

describe("server special result verification", () => {
  it("verifies a completed ladder game against the board", () => {
    let state = initial();
    for (const group of standardPuzzle.groups) state = guess(state, group.words.map(word => word.id));
    expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "ladder" })).toMatchObject({ result: "won", attemptCount: 4 });
    expect(verifySpecialFinishedSnapshot(standardPuzzle, { ...state, solvedGroupIds: [] }, { mode:"ladder" })).toBeNull();
  });

  describe("eski istemci biçimi (geçiş)", () => {
    it("recognizes risk bankruptcy and rejects a wager greater than balance", () => {
      const state = guess(initial(), standardPuzzle.groups.map(group => group.words[0]!.id));
      expect(state.status).toBe("playing");
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode:"risk", wagers:[100] })).toMatchObject({ result:"lost", attemptCount:1 });
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode:"risk", wagers:[101] })).toBeNull();
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode:"risk", wagers:[10] })).toBeNull();
    });
    it("recognizes bomb penalty endings and rejects an invalid bomb", () => {
      const bombId = g[0]!.words[0]!.id;
      let state = guess(initial(), wrong(0, bombId));
      state = guess(state, wrong(1, bombId));
      expect(state.status).toBe("playing");
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode:"bomb", bombId })).toMatchObject({ result:"lost", mistakesUsed:4 });
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode:"bomb", bombId:"not-a-card" })).toBeNull();
    });
  });

  describe("Risk: yeni kararlar (#173)", () => {
    it("kazanılan oyunu kararlarla doğrular", () => {
      let state = initial();
      for (let i = 0; i < 4; i++) state = solve(state, i);
      const plays = [{ stance: "safe", tier: null }, { stance: "legend", tier: g[1]!.difficulty }, { stance: "bold", tier: null }, { stance: "safe", tier: null }];
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "risk", plays })).toMatchObject({ result: "won", mistakesUsed: 0 });
    });
    it("puan sıfırlanınca oyun biter; sonrasında yapılan tahmin reddedilir", () => {
      // Efsane yalnız doğru tahminden sonra; iki Cesur yanlış (−50, −50) 100'ü sıfırlar.
      let state = guess(initial(), wrong(0));
      state = guess(state, wrong(1));
      expect(state.status).toBe("playing");
      const bold = { stance: "bold", tier: null };
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "risk", plays: [bold, bold] })).toMatchObject({ result: "lost", attemptCount: 2 });
      const after = solve(state, 0);
      expect(verifySpecialFinishedSnapshot(standardPuzzle, after, { mode: "risk", plays: [bold, bold, bold] })).toBeNull();
      // Güvenli kararlarla puan sıfırlanmaz: oyun sürüyor sayılır, bitmiş sonuç olarak kabul edilmez.
      const safe = { stance: "safe", tier: null };
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "risk", plays: [safe, safe] })).toBeNull();
    });
    it("kurala aykırı kararı reddeder", () => {
      let state = initial();
      for (let i = 0; i < 4; i++) state = solve(state, i);
      const legendFirst = [{ stance: "legend", tier: 1 }, { stance: "safe", tier: null }, { stance: "safe", tier: null }, { stance: "safe", tier: null }];
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "risk", plays: legendFirst })).toBeNull();
      const safe = { stance: "safe", tier: null };
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "risk", plays: [safe, safe, safe] })).toBeNull();
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "risk", plays: [safe, safe, safe, { stance: "all-in", tier: null }] })).toBeNull();
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "risk", plays: [safe, { stance: "legend", tier: 7 }, safe, safe] })).toBeNull();
    });
  });

  describe("Bomba: fitil ve soğutma (#173)", () => {
    const bombId = bombFor(standardPuzzle);
    const others = (n: number) => {
      // Bombayı içermeyen yanlış tahmin.
      const pick = g.map(group => group.words.find((word, i) => word.id !== bombId && i >= n % 3)!.id);
      return pick;
    };
    it("fitil bitince ek hatayla biter", () => {
      let state = initial();
      for (let turn = 0; turn < BOMB_FUSE; turn++) state = guess(state, others(turn));
      // 3 yanlış + patlama = 4 hata.
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "bomb", bombId, cooledAt: null })).toMatchObject({ result: "lost", mistakesUsed: 4 });
      // Aynı oyun eski kurallarla bitmiş sayılmaz.
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "bomb", bombId })).toBeNull();
    });
    it("soğutma fitili uzatır; uzamış fitille oyun bitmemişse sonuç reddedilir", () => {
      let state = initial();
      for (let turn = 0; turn < BOMB_FUSE; turn++) state = guess(state, others(turn));
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "bomb", bombId, cooledAt: 0 })).toBeNull();
    });
    it("bomba grubunu çözen ve kazanan oyunu doğrular; geçersiz soğutma anı reddedilir", () => {
      const bombGroup = g.findIndex(group => group.words.some(word => word.id === bombId));
      let state = solve(initial(), bombGroup);
      for (let i = 0; i < 4; i++) if (i !== bombGroup) state = solve(state, i);
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "bomb", bombId, cooledAt: null })).toMatchObject({ result: "won", mistakesUsed: 0 });
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "bomb", bombId, cooledAt: 9 })).toBeNull();
      expect(verifySpecialFinishedSnapshot(standardPuzzle, state, { mode: "bomb", bombId, cooledAt: "1" })).toBeNull();
    });
  });
});
