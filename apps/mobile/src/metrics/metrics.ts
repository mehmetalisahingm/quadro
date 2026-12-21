import type { KeyValueStore } from "../persistence/keyValue";

/**
 * Cihazda kalan anonim ölçüm (#210). Ağa hiçbir şey gönderilmez; kimlik, kelime, harf ya da tahta
 * tutulmaz, yalnız günlük sayılar. Gönderim ancak açık rıza ve veri güvenliği beyanıyla, ayrı bir
 * işte eklenebilir. Reklam tıklaması ve gelir burada ölçülmez.
 */
export const METRICS_KEY = "quadro-words:metrics:v1";
export const MAX_DAYS = 30;
/** Bundan uzun arka planda kalma yeni oturum sayılır. */
export const SESSION_GAP_MS = 30 * 60_000;
/** İlk hamle süresi dilimleri: <5 sn (hedef), <10, <30, ≥30. */
export const FIRST_MOVE_LIMITS_MS = [5_000, 10_000, 30_000] as const;

export type DayMetrics = {
  readonly day: number;
  readonly sessions: number;
  readonly moves: number;
  readonly words: number;
  readonly gamesOver: number;
  readonly firstMove: readonly [number, number, number, number];
};
export type Metrics = { readonly version: 1; readonly firstDay: number | null; readonly days: readonly DayMetrics[] };
export const EMPTY_METRICS: Metrics = { version: 1, firstDay: null, days: [] };

/** Türkiye günü (UTC+3). */
export const metricsDay = (nowMs: number): number => Math.floor((nowMs + 3 * 3_600_000) / 86_400_000);

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseMetrics(raw: string | null): Metrics {
  if (!raw) return EMPTY_METRICS;
  try {
    const v: unknown = JSON.parse(raw);
    if (!isObject(v) || v.version !== 1 || !(v.firstDay === null || isCount(v.firstDay)) || !Array.isArray(v.days)) return EMPTY_METRICS;
    const valid = v.days.every(
      (d: unknown) =>
        isObject(d) && [d.day, d.sessions, d.moves, d.words, d.gamesOver].every(isCount) &&
        Array.isArray(d.firstMove) && d.firstMove.length === 4 && d.firstMove.every(isCount),
    );
    return valid ? (v as unknown as Metrics) : EMPTY_METRICS;
  } catch {
    return EMPTY_METRICS;
  }
}

function updateDay(metrics: Metrics, nowMs: number, change: (day: DayMetrics) => DayMetrics): Metrics {
  const day = metricsDay(nowMs);
  const current = metrics.days.find((d) => d.day === day) ?? { day, sessions: 0, moves: 0, words: 0, gamesOver: 0, firstMove: [0, 0, 0, 0] as const };
  const days = [...metrics.days.filter((d) => d.day !== day), change(current)].sort((a, b) => a.day - b.day).slice(-MAX_DAYS);
  return { version: 1, firstDay: metrics.firstDay ?? day, days };
}

/** D1/D7 dönüşü; gün henüz geçmediyse ya da kaydı silindiyse null. */
export function returnedOn(metrics: Metrics, offset: number, nowMs: number): boolean | null {
  if (metrics.firstDay === null) return null;
  const target = metrics.firstDay + offset;
  if (metrics.days.some((d) => d.day === target && d.sessions > 0)) return true;
  const oldest = metrics.days[0]?.day ?? target;
  return metricsDay(nowMs) <= target || oldest > target ? null : false;
}

/** Ölçüm hatası oyunu asla durdurmaz: depo hataları yutulur. `now` testte değiştirilir. */
export function createMetricsRecorder(store: KeyValueStore, now: () => number = Date.now) {
  let metrics = EMPTY_METRICS;
  try {
    metrics = parseMetrics(store.get(METRICS_KEY));
  } catch {
    // Okunamayan ölçüm boş sayılır.
  }
  let sessionStart: number | null = null;
  let hiddenAt: number | null = null;
  let firstMovePending = false;

  const update = (change: (day: DayMetrics) => DayMetrics) => {
    metrics = updateDay(metrics, now(), change);
    try {
      store.set(METRICS_KEY, JSON.stringify(metrics));
    } catch {
      // Kaydedilemeyen ölçüm bir sonraki olayda yeniden denenir.
    }
  };
  const startSession = () => {
    sessionStart = now();
    firstMovePending = true;
    update((d) => ({ ...d, sessions: d.sessions + 1 }));
  };

  return {
    /** Uygulama öne geldi: ilk açılış ya da uzun aradan dönüş yeni oturumdur. */
    foreground() {
      const longGap = hiddenAt !== null && now() - hiddenAt >= SESSION_GAP_MS;
      hiddenAt = null;
      if (sessionStart === null || longGap) startSession();
    },
    background() {
      // Android inactive ardından background gönderebilir; ilk an esastır. İlk hamleden önce
      // ayrılan oyuncunun bekleme süresi ölçüme karışmasın diye o oturumun ilk hamlesi sayılmaz.
      hiddenAt ??= now();
      firstMovePending = false;
    },
    move(words: number, over: boolean) {
      const elapsed = sessionStart === null ? -1 : now() - sessionStart;
      const bucket = FIRST_MOVE_LIMITS_MS.findIndex((limit) => elapsed < limit);
      const countFirst = firstMovePending && elapsed >= 0;
      firstMovePending = false;
      update((d) => ({
        ...d,
        moves: d.moves + 1,
        words: d.words + words,
        gamesOver: d.gamesOver + (over ? 1 : 0),
        firstMove: countFirst
          ? (d.firstMove.map((n, i) => (i === (bucket < 0 ? 3 : bucket) ? n + 1 : n)) as unknown as DayMetrics["firstMove"])
          : d.firstMove,
      }));
    },
    /** "Kayıtlı verileri sil" ölçümü de siler. */
    clear() {
      metrics = EMPTY_METRICS;
      firstMovePending = false;
      try {
        store.remove(METRICS_KEY);
      } catch {
        // Silinemezse bir sonraki yazma boş ölçümün üzerine yazar.
      }
    },
    current: () => metrics,
  };
}
export type MetricsRecorder = ReturnType<typeof createMetricsRecorder>;
