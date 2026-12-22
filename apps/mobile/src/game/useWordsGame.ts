import {
  applyMove,
  canPlace,
  createGame,
  JOKER,
  rotate,
  shuffle,
  type GameState,
  type MoveResult,
  type Position,
} from "@quadro/words-engine";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";

import { createMetricsRecorder, type MetricsRecorder } from "../metrics/metrics";
import { deviceStore } from "../persistence/deviceStore";
import {
  createPersistence,
  DEFAULT_SETTINGS,
  EMPTY_META,
  EMPTY_RECORDS,
  type GameMeta,
  type Persistence,
  type Records,
  type Settings,
} from "../persistence/persistence";
import type { MessageKey } from "../i18n";
import type { Period } from "../progress/missions";
import { claimMission, EMPTY_PROGRESS, type Progress } from "../progress/progress";
import { afterMove, summarize } from "../progress/session";
import { GAME_DICTIONARY, GAME_SOURCE } from "./dictionary";
import { shortWordHint } from "./hints";

export type LastMove = { readonly result: MoveResult; readonly id: number; readonly clearedLetters: readonly (Position & { letter: string })[] };

function freshSeed(): number {
  // Oyun içi rastgelelik motorda tohumludur; yalnız yeni oyunun tohumu burada seçilir.
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

type Boot = {
  persistence: Persistence;
  metrics: MetricsRecorder;
  state: GameState;
  meta: GameMeta;
  records: Records;
  settings: Settings;
  progress: Progress;
  notice: MessageKey | null;
};

/** Açılış: kayıtlı oyun varsa oradan devam, yoksa yeni oyun. Okuma senkron ve doğrulanmış. */
function boot(): Boot {
  const persistence = createPersistence(deviceStore);
  const loaded = persistence.loadGame();
  const notice =
    loaded.source === "backup"
      ? "noticeBackup"
      : loaded.source === "corrupt"
        ? "noticeCorrupt"
        : null;
  return {
    persistence,
    metrics: createMetricsRecorder(deviceStore),
    state: loaded.state ?? createGame({ seed: freshSeed(), source: GAME_SOURCE }),
    meta: loaded.state ? loaded.meta : EMPTY_META,
    records: persistence.loadRecords(),
    settings: persistence.loadSettings(),
    progress: persistence.loadProgress(),
    notice,
  };
}

/**
 * Oyun durumu, kayıt ve rekorlar. Her hamle anında cihaza yazılır (#208); süreç öldürülse ya da
 * uygulama arka planda kapatılsa bile açılışta son hamleden devam edilir.
 */
export function useWordsGame() {
  const [initial] = useState(boot);
  const { persistence, metrics } = initial;
  const [state, setState] = useState<GameState>(initial.state);
  const [meta, setMeta] = useState<GameMeta>(initial.meta);
  const [records, setRecords] = useState<Records>(initial.records);
  const [settings, setSettings] = useState<Settings>(initial.settings);
  const [progress, setProgress] = useState<Progress>(initial.progress);
  // Görev günü ve sezon saati: render saf kalsın diye saat durumda tutulur; dakikada bir ve uygulama öne gelince yenilenir.
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") setNow(Date.now());
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  const [notice, setNotice] = useState<MessageKey | null>(initial.notice);
  /** Son hamle iki harfli bir kelime kurduysa o kelime: "en az 3 harf" ipucu için (kelime silinmez). */
  const [shortWord, setShortWord] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const moveId = useRef(0);

  // Arka plana geçerken son durumu bir kez daha yaz (her hamlede zaten yazılıyor).
  const latest = useRef({ state, meta });
  useEffect(() => {
    latest.current = { state, meta };
  });
  useEffect(() => {
    metrics.foreground();
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        metrics.foreground();
        return;
      }
      persistence.saveGame(latest.current.state, latest.current.meta);
      metrics.background();
    });
    return () => subscription.remove();
  }, [persistence, metrics]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const tryPlace = useCallback(
    (slot: number, row: number, col: number, letter?: string): MoveResult | null => {
      if (!canPlace(state, slot, row, col)) return null;
      // Joker taşının harfi (#215) oyuncu tarafından seçilip buraya verilir.
      const outcome = applyMove(state, letter ? { slot, row, col, letter } : { slot, row, col }, GAME_DICTIONARY, GAME_SOURCE);
      if (!outcome.ok) return null;
      // Silinen harfleri animasyon için yerleştirme sonrası (silme öncesi) tahtadan topla.
      const piece = state.tray[slot];
      const clearedLetters = outcome.result.cleared.map((p) => {
        const placedIndex = outcome.result.placed.findIndex((q) => q.row === p.row && q.col === p.col);
        const pieceLetter = placedIndex >= 0 ? (piece?.cells[placedIndex]?.letter ?? "") : null;
        const shown = pieceLetter === null ? (state.board[p.row]?.[p.col] ?? "") : pieceLetter === JOKER ? (letter ?? "") : pieceLetter;
        return { ...p, letter: shown };
      });

      const lengths = outcome.result.words.map((w) => w.word.length);
      // Karıştırmayla (#215) süren oyun ikinci kez bitebilir; oyun sayısı, görev ve ölçüm yalnız ilk bitişi sayar.
      const firstEnd = outcome.state.over && !meta.counted;
      const nextMeta: GameMeta = { ...meta, longestWord: Math.max(meta.longestWord, ...lengths, 0), ...(outcome.state.over ? { counted: true as const } : {}) };
      persistence.saveGame(outcome.state, nextMeta);
      let nextRecords = persistence.recordWords(records, lengths);
      if (outcome.state.over) nextRecords = persistence.recordGameEnd(nextRecords, outcome.state.score, nextMeta.assisted, meta.counted);
      // İlerleme oyun kaydından sonra yazılır: süreç arada ölürse hamle yeniden sayılmaz, en kötü ihtimalle hiç sayılmaz.
      const moveTime = Date.now();
      const nextProgress = afterMove(progress, { ...outcome.state, over: firstEnd }, outcome.result, moveTime);
      persistence.saveProgress(nextProgress);

      metrics.move(lengths.length, firstEnd);

      setState(outcome.state);
      setMeta(nextMeta);
      setRecords(nextRecords);
      setProgress(nextProgress);
      setNow(moveTime);
      setShortWord(outcome.result.words.length === 0 ? shortWordHint(outcome.state.board, outcome.result.placed) : null);
      moveId.current += 1;
      setLastMove({ result: outcome.result, id: moveId.current, clearedLetters });
      return outcome.result;
    },
    [state, meta, records, progress, persistence, metrics],
  );

  /** Tamamlanan görevin XP ödülü. Bitmemiş ya da alınmış görev durumu değiştirmez. */
  const claim = useCallback(
    (period: Period, id: string) => {
      const claimTime = Date.now();
      const next = claimMission(progress, period, id, claimTime);
      setNow(claimTime);
      if (next.claimed.length === progress.claimed.length) return;
      persistence.saveProgress(next);
      setProgress(next);
    },
    [progress, persistence],
  );

  /** Ücretsiz yeniden başlatma. Yarım bırakılan oyunun skoru da rekora işlenir. */
  /** Kazanılmış karıştırma hakkıyla tepsiyi yeniler (#215). Hamle sayılmaz; seçim ve son hamle sıfırlanır. */
  const shuffleTray = useCallback(() => {
    const outcome = shuffle(state, GAME_SOURCE);
    if (!outcome.ok) return false;
    persistence.saveGame(outcome.state, meta);
    setState(outcome.state);
    setLastMove(null);
    setShortWord(null);
    return true;
  }, [state, meta, persistence]);

  /** Tepsideki parçayı saat yönünde döndürür (#215). Ücretsiz, hamle sayılmaz. */
  const rotateSlot = useCallback(
    (slot: number) => {
      const outcome = rotate(state, slot);
      if (!outcome.ok) return false;
      persistence.saveGame(outcome.state, meta);
      setState(outcome.state);
      return true;
    },
    [state, meta, persistence],
  );

  const restart = useCallback(() => {
    let nextRecords = records;
    if (!state.over && state.moveCount > 0) nextRecords = persistence.recordGameEnd(records, state.score, meta.assisted, meta.counted);
    const fresh = createGame({ seed: freshSeed(), source: GAME_SOURCE });
    persistence.clearGame();
    persistence.saveGame(fresh, EMPTY_META);
    setRecords(nextRecords);
    setState(fresh);
    setMeta(EMPTY_META);
    setLastMove(null);
    setShortWord(null);
  }, [state, meta, records, persistence]);

  const updateSettings = useCallback(
    (patch: Partial<Omit<Settings, "version">>) => {
      setSettings((current) => {
        const next = { ...current, ...patch };
        persistence.saveSettings(next);
        return next;
      });
    },
    [persistence],
  );

  /** Cihazdaki tüm Quadro Words verisini siler ve temiz bir oyunla başlar. */
  const eraseAll = useCallback(() => {
    persistence.clearAll();
    metrics.clear();
    const fresh = createGame({ seed: freshSeed(), source: GAME_SOURCE });
    setRecords(EMPTY_RECORDS);
    setSettings(DEFAULT_SETTINGS);
    setProgress(EMPTY_PROGRESS);
    setState(fresh);
    setMeta(EMPTY_META);
    setLastMove(null);
    setNotice("noticeErased");
  }, [persistence, metrics]);

  const summary = useMemo(() => summarize(progress, now), [progress, now]);

  const best = meta.assisted ? records.best : Math.max(records.best, state.score);

  return {
    state,
    meta,
    best,
    records,
    settings,
    progress: summary,
    notice,
    shortWord,
    lastMove,
    tryPlace,
    restart,
    updateSettings,
    eraseAll,
    shuffleTray,
    rotateSlot,
    claim,
    canPlaceAt: (slot: number, row: number, col: number) => canPlace(state, slot, row, col),
  };
}
