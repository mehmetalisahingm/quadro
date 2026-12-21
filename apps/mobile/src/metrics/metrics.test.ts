import { describe, expect, it } from "vitest";

import type { KeyValueStore } from "../persistence/keyValue";
import { createMetricsRecorder, EMPTY_METRICS, MAX_DAYS, METRICS_KEY, metricsDay, parseMetrics, returnedOn, SESSION_GAP_MS } from "./metrics";

const DAY = 86_400_000;
const START = Date.parse("2026-12-04T12:00:00+03:00");
function setup() {
  const data = new Map<string, string>();
  const store: KeyValueStore = { get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k) };
  const clock = { now: START };
  return { data, store, clock, recorder: createMetricsRecorder(store, () => clock.now) };
}

describe("cihazda kalan ölçüm", () => {
  it.each([[4999, 0], [5000, 1], [10_000, 2], [30_000, 3]])("ilk hamle %i ms → dilim %i, oturumda bir kez", (ms, bucket) => {
    const { recorder, clock } = setup();
    recorder.foreground();
    clock.now += ms;
    recorder.move(0, false);
    recorder.move(2, true);
    const day = recorder.current().days[0]!;
    expect(day).toMatchObject({ sessions: 1, moves: 2, words: 2, gamesOver: 1 });
    expect(day.firstMove.reduce((a, b) => a + b)).toBe(1);
    expect(day.firstMove[bucket]).toBe(1);
  });

  it("kısa ara aynı oturum, uzun ara yeni oturum; inactive+background tek ayrılıştır", () => {
    const { recorder, clock } = setup();
    recorder.foreground();
    recorder.background();
    clock.now += SESSION_GAP_MS - 1;
    recorder.foreground();
    expect(recorder.current().days[0]!.sessions).toBe(1);
    recorder.background();
    clock.now += SESSION_GAP_MS - 1;
    recorder.background();
    clock.now += 1;
    recorder.foreground();
    expect(recorder.current().days[0]!.sessions).toBe(2);
  });

  it("ilk hamleden önce ayrılınca ve saat geri gidince ilk hamle süresi sayılmaz", () => {
    const a = setup();
    a.recorder.foreground();
    a.recorder.background();
    a.recorder.foreground();
    a.recorder.move(0, false);
    expect(a.recorder.current().days[0]!.firstMove).toEqual([0, 0, 0, 0]);
    const b = setup();
    b.recorder.foreground();
    b.clock.now -= 1000;
    b.recorder.move(0, false);
    expect(b.recorder.current().days[0]!.firstMove).toEqual([0, 0, 0, 0]);
  });

  it("D1 ve D7: gün geçmediyse null, dönmediyse false, döndüyse true", () => {
    const { recorder, clock } = setup();
    recorder.foreground();
    expect(returnedOn(recorder.current(), 1, clock.now)).toBeNull();
    clock.now += DAY;
    expect(returnedOn(recorder.current(), 1, clock.now)).toBeNull();
    recorder.background();
    clock.now += DAY;
    expect(returnedOn(recorder.current(), 1, clock.now)).toBe(false);
    clock.now += 5 * DAY;
    recorder.foreground();
    expect(returnedOn(recorder.current(), 7, clock.now)).toBe(true);
  });

  it("en çok 30 gün saklar, ilk gün korunur", () => {
    const { recorder, clock } = setup();
    for (let i = 0; i < 40; i++, clock.now += DAY) recorder.move(0, false);
    expect(recorder.current().days).toHaveLength(MAX_DAYS);
    expect(recorder.current().firstDay).toBe(metricsDay(START));
    expect(returnedOn(recorder.current(), 1, clock.now)).toBeNull();
  });

  it("kalıcıdır, silinebilir; kayıtta yalnız sayılar vardır", () => {
    const { recorder, store, data } = setup();
    recorder.foreground();
    recorder.move(1, false);
    expect(createMetricsRecorder(store).current()).toEqual(recorder.current());
    expect(Object.keys(recorder.current().days[0]!).sort()).toEqual(["day", "firstMove", "gamesOver", "moves", "sessions", "words"]);
    recorder.clear();
    expect(data.has(METRICS_KEY)).toBe(false);
  });

  it("depo hatası oyunu durdurmaz, bozuk kayıt boş sayılır", () => {
    const fail = () => {
      throw new Error("depo");
    };
    const recorder = createMetricsRecorder({ get: fail, set: fail, remove: fail });
    expect(() => {
      recorder.foreground();
      recorder.move(1, true);
      recorder.clear();
    }).not.toThrow();
    for (const raw of [null, "{", "[]", '{"version":2}', '{"version":1,"firstDay":1,"days":[{}]}']) expect(parseMetrics(raw)).toEqual(EMPTY_METRICS);
  });
});
