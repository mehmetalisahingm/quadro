import { applyMove, createGame, legalPlacements, serializeState, type Dictionary, type GameState } from "@quadro/words-engine";
import { describe, expect, it } from "vitest";

import { memoryStore, type KeyValueStore } from "./keyValue";
import { EMPTY_PROGRESS } from "../progress/progress";
import { createPersistence, DEFAULT_SETTINGS, EMPTY_META, EMPTY_RECORDS, KEYS } from "./persistence";

const none: Dictionary = { has: () => false };

/** Birkaç yasal hamle oynanmış bir oyun. */
function playedGame(seed: number, moves: number): GameState {
  let state = createGame({ seed });
  for (let i = 0; i < moves; i++) {
    const slot = state.tray.findIndex((_, s) => legalPlacements(state, s).length > 0);
    const spot = legalPlacements(state, slot)[0]!;
    const outcome = applyMove(state, { slot, ...spot }, none);
    if (!outcome.ok) throw new Error(outcome.reason);
    state = outcome.state;
  }
  return state;
}

describe("oyun kaydı", () => {
  it("kaydedilen oyun aynen geri yüklenir (yeniden açılış)", () => {
    const store = memoryStore();
    const persistence = createPersistence(store);
    const state = playedGame(11, 5);
    persistence.saveGame(state, { longestWord: 5, assisted: false }, "endless");

    const reopened = createPersistence(store).loadGame("endless");
    expect(reopened.source).toBe("main");
    expect(reopened.state && serializeState(reopened.state)).toBe(serializeState(state));
    expect(reopened.state ? reopened.meta : null).toEqual({ longestWord: 5, assisted: false });
  });

  it("kayıt yoksa yeni oyun", () => {
    expect(createPersistence(memoryStore()).loadGame("endless")).toEqual({ state: null, source: "none" });
  });

  it("ana kayıt bozulursa bir önceki hamlenin yedeğinden devam edilir", () => {
    const store = memoryStore();
    const persistence = createPersistence(store);
    const first = playedGame(12, 3);
    const second = playedGame(12, 4);
    persistence.saveGame(first, EMPTY_META, "endless");
    persistence.saveGame(second, EMPTY_META, "endless");
    store.set(KEYS.game, '{"version":"0.1.0","board":');

    const loaded = createPersistence(store).loadGame("endless");
    expect(loaded.source).toBe("backup");
    expect(loaded.state && serializeState(loaded.state)).toBe(serializeState(first));
  });

  it("ana kayıt ve yedek bozuksa 'corrupt' döner; uygulama yeni oyun başlatır", () => {
    const store = memoryStore({ [KEYS.game]: "çöp", [KEYS.gameBackup]: "{}" });
    expect(createPersistence(store).loadGame("endless")).toEqual({ state: null, source: "corrupt" });
  });

  it("motor sürümü değişmiş kayıt devam ettirilmez", () => {
    const store = memoryStore();
    const old = JSON.parse(serializeState(playedGame(13, 2))) as Record<string, unknown>;
    old.version = "0.0.9";
    store.set(KEYS.game, JSON.stringify(old));
    expect(createPersistence(store).loadGame("endless").state).toBeNull();
  });

  it("bitmiş oyun devam ettirilmez", () => {
    const store = memoryStore();
    const over = { ...playedGame(14, 1), over: true };
    store.set(KEYS.game, serializeState(over));
    expect(createPersistence(store).loadGame("endless")).toEqual({ state: null, source: "none" });
  });

  it("süreç yazma sırasında öldürülse de (ana kayıt yazılamadı) geçerli bir kayıt kalır", () => {
    const backing = memoryStore();
    let failNextGameWrite = false;
    const flaky: KeyValueStore = {
      get: backing.get,
      remove: backing.remove,
      set: (key, value) => {
        if (key === KEYS.game && failNextGameWrite) throw new Error("süreç öldürüldü");
        backing.set(key, value);
      },
    };
    const persistence = createPersistence(flaky);
    const first = playedGame(15, 3);
    persistence.saveGame(first, EMPTY_META, "endless");
    failNextGameWrite = true;
    expect(persistence.saveGame(playedGame(15, 4), EMPTY_META, "endless")).toBe(false);

    const loaded = createPersistence(backing).loadGame("endless");
    expect(loaded.state && serializeState(loaded.state)).toBe(serializeState(first));
  });

  it("depo hiç çalışmasa da (okuma/yazma hata verir) çökmez", () => {
    const broken: KeyValueStore = { get: () => { throw new Error("x"); }, set: () => { throw new Error("x"); }, remove: () => { throw new Error("x"); } };
    const persistence = createPersistence(broken);
    expect(persistence.loadGame("endless")).toEqual({ state: null, source: "none" });
    expect(persistence.saveGame(playedGame(16, 1), EMPTY_META, "endless")).toBe(false);
    expect(persistence.loadRecords()).toEqual(EMPTY_RECORDS);
    expect(() => persistence.clearAll()).not.toThrow();
  });
});

describe("rekorlar ve ayarlar", () => {
  it("desteksiz ve destekli rekor ayrı tutulur; rekor yalnız yükselir", () => {
    const persistence = createPersistence(memoryStore());
    let records = persistence.loadRecords();
    records = persistence.recordGameEnd(records, 1200, false);
    records = persistence.recordGameEnd(records, 800, false);
    records = persistence.recordGameEnd(records, 5000, true);
    expect(records).toMatchObject({ best: 1200, bestAssisted: 5000, games: 3 });
    expect(persistence.loadRecords()).toEqual(records);
  });

  it("karıştırmayla süren oyunun ikinci bitişi yeni oyun sayılmaz, rekor yine yükselir", () => {
    const store = memoryStore();
    const persistence = createPersistence(store);
    const first = persistence.recordGameEnd(EMPTY_RECORDS, 900, false);
    const second = persistence.recordGameEnd(first, 1500, false, true);
    expect(second).toMatchObject({ games: 1, best: 1500 });
    persistence.saveGame(playedGame(19, 2), { longestWord: 4, assisted: false, counted: true }, "daily");
    expect(createPersistence(store).loadGame("daily")).toMatchObject({ source: "main", meta: { longestWord: 4, assisted: false, counted: true } });
  });

  it("kelime sayısı ve en uzun kelime uzunluğu birikir", () => {
    const persistence = createPersistence(memoryStore());
    let records = persistence.recordWords(EMPTY_RECORDS, [4, 6]);
    records = persistence.recordWords(records, [5]);
    expect(records).toMatchObject({ words: 3, longestWord: 6 });
  });

  it("bozuk ya da kurcalanmış rekor ve ayar kaydı varsayılana döner", () => {
    const store = memoryStore({
      [KEYS.records]: JSON.stringify({ version: 1, best: -5, bestAssisted: 0, games: 0, words: 0, longestWord: 0 }),
      [KEYS.settings]: "{bozuk",
    });
    const persistence = createPersistence(store);
    expect(persistence.loadRecords()).toEqual(EMPTY_RECORDS);
    expect(persistence.loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it("ayarlar kalıcıdır", () => {
    const store = memoryStore();
    createPersistence(store).saveSettings({ version: 1, haptics: false, tutorialSeen: true, locale: "en", mode: "daily" });
    expect(createPersistence(store).loadSettings()).toEqual({ version: 1, haptics: false, tutorialSeen: true, locale: "en", mode: "daily" });
  });

  it("dil alanı olmayan eski ayar kaydı cihaz diline düşer; tanınmayan dil de", () => {
    const store = memoryStore({ [KEYS.settings]: JSON.stringify({ version: 1, haptics: false, tutorialSeen: true }) });
    expect(createPersistence(store).loadSettings()).toEqual({ version: 1, haptics: false, tutorialSeen: true, locale: "system", mode: "endless" });
    store.set(KEYS.settings, JSON.stringify({ version: 1, haptics: true, tutorialSeen: false, locale: "de" }));
    expect(createPersistence(store).loadSettings().locale).toBe("system");
  });

  it("her mod kendi yuvasında: günlük oyun sonsuz oyunu ezmez, dönem ve kimlik geri okunur", () => {
    const store = memoryStore();
    const persistence = createPersistence(store);
    const endless = playedGame(21, 2);
    const daily = playedGame(22, 4);
    persistence.saveGame(endless, EMPTY_META, "endless");
    persistence.saveGame(daily, { longestWord: 4, assisted: false, gameId: "abc", period: 20794 }, "daily");
    const reopened = createPersistence(store);
    const e = reopened.loadGame("endless");
    const d = reopened.loadGame("daily");
    expect(e.state && serializeState(e.state)).toBe(serializeState(endless));
    expect(d.state && serializeState(d.state)).toBe(serializeState(daily));
    expect(d.state ? d.meta : null).toEqual({ longestWord: 4, assisted: false, gameId: "abc", period: 20794 });
    expect(reopened.loadGame("weekly").source).toBe("none");
    reopened.clearGame("daily");
    expect(reopened.loadGame("daily").source).toBe("none");
    expect(reopened.loadGame("endless").source).toBe("main");
  });

  it("ilerleme kaydedilir; bozuk kayıt boş ilerlemeyle başlar", () => {
    const store = memoryStore();
    const persistence = createPersistence(store);
    expect(persistence.loadProgress()).toEqual(EMPTY_PROGRESS);
    const saved = { ...EMPTY_PROGRESS, xp: 300, season: { key: 2, xp: 300 } };
    expect(persistence.saveProgress(saved)).toBe(true);
    expect(createPersistence(store).loadProgress()).toEqual(saved);
    store.set(KEYS.progress, "{bozuk");
    expect(createPersistence(store).loadProgress()).toEqual(EMPTY_PROGRESS);
    store.set(KEYS.progress, JSON.stringify({ ...saved, xp: -5 }));
    expect(createPersistence(store).loadProgress()).toEqual(EMPTY_PROGRESS);
  });

  it("verileri sil: oyun, yedek, rekor, ayarlar ve ilerleme cihazdan kalkar", () => {
    const store = memoryStore();
    const persistence = createPersistence(store);
    persistence.saveGame(playedGame(17, 2), EMPTY_META, "endless");
    persistence.saveGame(playedGame(17, 3), EMPTY_META, "endless");
    persistence.recordGameEnd(EMPTY_RECORDS, 100, false);
    persistence.saveSettings({ version: 1, haptics: false, tutorialSeen: true, locale: "tr", mode: "weekly" });
    persistence.saveGame(playedGame(18, 2), { ...EMPTY_META, gameId: "g", period: 3 }, "daily");
    persistence.saveGame(playedGame(18, 3), { ...EMPTY_META, gameId: "g", period: 3 }, "daily");
    persistence.saveProgress({ ...EMPTY_PROGRESS, xp: 300 });
    persistence.clearAll();
    expect(store.dump()).toEqual({});
  });
});
