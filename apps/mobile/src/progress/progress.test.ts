import { describe, expect, it } from "vitest";

import { dailySeed, dayKey, dayNumber, seasonNumber, weeklySeed, weekNumber } from "./calendar";
import { levelForXp, missionsFor, xpForLevel } from "./missions";
import {
  claimMission, completeDaily, DAILY_XP, EMPTY_PROGRESS, grantAchievements, missionStatus, parseProgress, recordMove, rollover, selectTheme,
  unlockedThemes, type MoveEvent, type Progress,
} from "./progress";

const at = (iso: string) => Date.parse(iso);
const NOON = at("2026-12-03T12:00:00+03:00"); // perşembe
const DAY = 86_400_000;
const D = dayNumber(NOON);
const move = (patch: Partial<MoveEvent> = {}): MoveEvent => ({ mode: "endless", gameId: "g1", seq: 1, points: 10, wordLengths: [4], over: false, ...patch });
const big = (seq = 1) => move({ seq, points: 5000, wordLengths: Array<number>(100).fill(5), over: true });
/** Günün bütün görevlerini bitirecek kadar hamle. */
const finishAll = (p: Progress, now: number, gameId = "g1") => {
  for (let seq = 1; seq <= 200; seq++) p = recordMove(p, { ...big(seq), gameId }, now);
  return p;
};

describe("takvim", () => {
  it("gün Türkiye gece yarısında değişir, cihaz dilimine bakmaz", () => {
    expect(dayKey(dayNumber(at("2026-12-03T23:59:59+03:00")))).toBe("2026-12-03");
    expect(dayKey(dayNumber(at("2026-12-04T00:00:00+03:00")))).toBe("2026-12-04");
    expect(dayNumber(at("2026-12-03T23:30:00-08:00"))).toBe(dayNumber(at("2026-12-04T10:30:00+03:00")));
  });
  it("hafta pazartesi başlar", () => {
    const monday = dayNumber(at("2026-12-07T00:00:00+03:00"));
    expect(weekNumber(monday)).toBe(weekNumber(monday - 1) + 1);
    expect(weekNumber(monday + 6)).toBe(weekNumber(monday));
  });
  it("tohum aynı gün sabit, ertesi gün farklı", () => {
    expect(dailySeed(D)).toBe(dailySeed(D));
    expect(dailySeed(D)).not.toBe(dailySeed(D + 1));
    expect(weeklySeed(D)).toBe(weeklySeed(D + 1));
    expect(weeklySeed(D)).not.toBe(weeklySeed(D + 7));
  });
});

describe("görevler", () => {
  it("herkeste aynı, ölçütler farklı, kimlikler döneme özgü", () => {
    for (let d = D; d < D + 60; d++) {
      const list = missionsFor("daily", d);
      expect(list).toEqual(missionsFor("daily", d));
      expect(new Set(list.map((m) => m.metric)).size).toBe(3);
      expect(list.every((m) => m.id.startsWith(`daily:${d}:`))).toBe(true);
    }
    expect(missionsFor("weekly", D)).toEqual(missionsFor("weekly", D + 1));
  });
  it("bitmemiş ve bilinmeyen görev ödenmez", () => {
    const id = missionsFor("daily", D)[0]!.id;
    expect(claimMission(EMPTY_PROGRESS, "daily", id, NOON).xp).toBe(0);
    expect(claimMission(finishAll(EMPTY_PROGRESS, NOON), "daily", "daily:0:words", NOON).xp).toBe(0);
  });
  it.each(["daily", "weekly"] as const)("%s ödülü bir kez ödenir", (period) => {
    const m = missionsFor(period, D)[0]!;
    const once = claimMission(finishAll(EMPTY_PROGRESS, NOON), period, m.id, NOON);
    expect(once.xp).toBe(m.xp);
    expect(claimMission(once, period, m.id, NOON).xp).toBe(m.xp);
    expect(missionStatus(once, period, NOON)[0]).toMatchObject({ done: true, claimed: true });
  });
  it("saati ileri alıp geri dönmek aynı ödülü yeniden açmaz", () => {
    const m = missionsFor("daily", D)[0]!;
    let p = claimMission(finishAll(EMPTY_PROGRESS, NOON), "daily", m.id, NOON);
    p = rollover(p, NOON + DAY);
    p = claimMission(finishAll(p, NOON, "g2"), "daily", m.id, NOON);
    expect(p.xp).toBe(m.xp);
  });
});

describe("hamle sayımı", () => {
  it("aynı ya da eski hamle yeniden sayılmaz, yeni oyun sayılır", () => {
    let p = recordMove(EMPTY_PROGRESS, move({ seq: 2 }), NOON);
    p = recordMove(p, move({ seq: 2 }), NOON);
    p = recordMove(p, move({ seq: 1 }), NOON);
    expect(p.totals).toMatchObject({ moves: 1, words: 1, longWords: 0, score: 10 });
    expect(recordMove(p, move({ gameId: "g2" }), NOON).totals.moves).toBe(2);
  });
  it("modların hamle izleri ayrı", () => {
    let p = recordMove(EMPTY_PROGRESS, move({ seq: 5 }), NOON);
    p = recordMove(p, move({ mode: "daily", gameId: "d" }), NOON);
    expect(recordMove(p, move({ seq: 5 }), NOON).totals.moves).toBe(2);
  });
  it("gün ve sezon dönünce dönem sıfırlanır, toplam korunur", () => {
    const p = { ...completeDaily(recordMove(EMPTY_PROGRESS, move(), NOON), D, NOON) };
    const next = rollover(p, NOON + 28 * DAY);
    expect(seasonNumber(D + 28)).toBe(seasonNumber(D) + 1);
    expect(p.season.xp).toBe(DAILY_XP);
    expect(next.season.xp).toBe(0);
    expect(next.daily.counters.moves).toBe(0);
    expect(next.totals.moves).toBe(1);
    expect(next.xp).toBe(DAILY_XP);
  });
});

describe("günlük oyun ve seri", () => {
  const play = (p: Progress, offset: number) => completeDaily(p, D + offset, NOON + offset * DAY);
  it("aynı gün bir kez; gece yarısını aşan oyun kendi gününe yazılır", () => {
    const p = completeDaily(EMPTY_PROGRESS, D, NOON + DAY);
    expect(p.streak).toMatchObject({ count: 1, lastDay: D });
    expect(completeDaily(p, D, NOON + DAY)).toMatchObject({ xp: DAILY_XP, streak: { count: 1 } });
    expect(completeDaily(p, D + 1, NOON + DAY).streak.count).toBe(2);
  });
  it("gelecekteki gün kabul edilmez", () => expect(completeDaily(EMPTY_PROGRESS, D + 1, NOON).xp).toBe(0));
  it("kaçırılan gün dinlenmeyle korunur; hak bitince seri yeniden başlar, en iyi kalır", () => {
    let p = play(play(EMPTY_PROGRESS, 0), 2);
    expect(p.streak).toMatchObject({ count: 2, rests: 0 });
    p = play(p, 4);
    expect(p.streak).toMatchObject({ count: 1, best: 2 });
  });
  it("yedi günde bir hak kazanılır, en çok iki", () => {
    let p: Progress = EMPTY_PROGRESS;
    for (let i = 0; i < 30; i++) p = play(p, i);
    expect(p.streak).toMatchObject({ count: 30, rests: 2 });
  });
  it("yanlış ileri saat düzeltilince seri silinmez ve takılı kalmaz", () => {
    let p = play(EMPTY_PROGRESS, 400);
    p = play(p, 0);
    p = play(p, 1);
    expect(p.streak).toMatchObject({ count: 2, lastDay: D + 1 });
  });
});

describe("seviye, başarım ve tema", () => {
  it("seviye sınırları", () => {
    for (let n = 2; n < 60; n++) {
      expect(levelForXp(xpForLevel(n))).toBe(n);
      expect(levelForXp(xpForLevel(n) - 1)).toBe(n - 1);
    }
    expect(levelForXp(0)).toBe(1);
  });
  it("başarım bir kez ödenir", () => {
    const p = grantAchievements(recordMove(EMPTY_PROGRESS, move({ wordLengths: Array<number>(10).fill(4) }), NOON), NOON);
    expect(p.claimed).toEqual(["ach:words-10"]);
    expect(grantAchievements(p, NOON).xp).toBe(p.xp);
  });
  it("kilitli tema seçilemez", () => {
    expect(selectTheme(EMPTY_PROGRESS, "sea").theme).toBe("classic");
    const p = { ...EMPTY_PROGRESS, xp: xpForLevel(3) };
    expect(unlockedThemes(p)).toEqual(["classic", "sea"]);
    expect(selectTheme(p, "sea").theme).toBe("sea");
  });
});

describe("kayıt", () => {
  it("gidiş dönüş aynı", () => {
    const p = completeDaily(finishAll(EMPTY_PROGRESS, NOON), D, NOON);
    expect(parseProgress(JSON.stringify(p))).toEqual(p);
  });
  it.each([null, "", "{", "[]", "{}", JSON.stringify({ ...EMPTY_PROGRESS, version: 2 }), JSON.stringify({ ...EMPTY_PROGRESS, xp: -1 }),
    JSON.stringify({ ...EMPTY_PROGRESS, claimed: [1] }), JSON.stringify({ ...EMPTY_PROGRESS, marks: {} }),
    JSON.stringify({ ...EMPTY_PROGRESS, streak: { ...EMPTY_PROGRESS.streak, rests: 9 } })])("bozuk kayıt reddedilir: %s", (raw) => {
    expect(parseProgress(raw)).toBeNull();
  });
  it("kilitli tema taşıyan kayıt klasiğe düşer", () => {
    expect(parseProgress(JSON.stringify({ ...EMPTY_PROGRESS, theme: "night" }))?.theme).toBe("classic");
  });
});
