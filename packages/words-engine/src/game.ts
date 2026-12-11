import type { Board, Cell, Position } from "./board";
import { resolveConfig, type EngineConfig } from "./config";
import { TURKISH_ALPHABET } from "./dictionary";
import { isJokerPiece, JOKER, makePiece, naivePieceSource, rotatePiece, type Piece, type PieceSource } from "./pieces";
import { randomStep } from "./random";
import { clearedCells, findWords, scoreWords, type Dictionary, type FoundWord } from "./words";

/** Motorun sürümü: snapshot ve replay kayıtları bu değeri taşır. Kural değişince artar. */
export const ENGINE_VERSION = "0.2.0";

/** Tüm oyun durumu. Düz veri: JSON'a yazılabilir, snapshot'ın kendisidir. */
export type GameState = {
  readonly version: string;
  readonly seed: number;
  readonly config: EngineConfig;
  readonly board: Board;
  /** Her zaman trayCapacity uzunlukta; kullanılan yuva aynı hamlede yenilenir. */
  readonly tray: readonly Piece[];
  /** Parça kaynağının üreteç durumu. */
  readonly rng: number;
  readonly nextPieceId: number;
  readonly score: number;
  readonly moveCount: number;
  readonly wordCount: number;
  readonly over: boolean;
  /** Oyun başına tek kurtarma hakkı kullanıldı mı (#215). */
  readonly rescueUsed: boolean;
  /** Skor kurtarma yardımıyla mı alındı: destekli skor ayrı rekora yazılır (#202). */
  readonly assisted: boolean;
  /** Tahtadaki altın harflerin konumları ("satır:sütun", #215). Eski kayıtlarda yok: boş. */
  readonly gold?: readonly string[];
  /** Kazanılmış, kullanılmamış karıştırma hakkı (#215). Eski kayıtlarda yok: 0. */
  readonly shuffles?: number;
};

export type Move = {
  readonly slot: number;
  readonly row: number;
  readonly col: number;
  /** Joker taşı konurken oyuncunun seçtiği harf (#215). Joker olmayan parçada verilmez. */
  readonly letter?: string;
};

export type MoveResult = {
  readonly placed: readonly Position[];
  readonly words: readonly FoundWord[];
  readonly cleared: readonly Position[];
  readonly points: number;
  readonly over: boolean;
};

export type MoveOutcome =
  | { readonly ok: true; readonly state: GameState; readonly result: MoveResult }
  | { readonly ok: false; readonly reason: "game-over" | "bad-slot" | "out-of-bounds" | "occupied" | "joker-letter" | "bad-letter" };

export type CreateGameOptions = {
  readonly seed: number;
  readonly config?: Partial<EngineConfig>;
  readonly source?: PieceSource;
};

function emptyBoard(size: number): Cell[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, (): Cell => null));
}

type DrawInput = {
  rng: number;
  nextPieceId: number;
  moveCount: number;
  board: readonly (readonly Cell[])[];
  tray: readonly Piece[];
  minWordLength: number;
  goldRate?: number | undefined;
  jokerRate?: number | undefined;
};

function drawPiece(state: DrawInput, source: PieceSource) {
  const drawn = source(state.rng, { id: state.nextPieceId, moveCount: state.moveCount, board: state.board, tray: state.tray, minWordLength: state.minWordLength });
  let { piece, rng } = drawn;
  // Joker: üreticiden bağımsız, oyunun üretecinden. Ayar yoksa üreteç ilerlemez. Joker altın olmaz.
  if (state.jokerRate) {
    const roll = randomStep(rng);
    rng = roll.state;
    if (roll.value < state.jokerRate) return { piece: makePiece(piece.id, "single", [JOKER]), rng, nextPieceId: state.nextPieceId + 1 };
  }
  // Altın harf: üreticiden bağımsız, oyunun üretecinden (belirlenimci). Ayar yoksa üreteç ilerlemez.
  if (state.goldRate) {
    const roll = randomStep(rng);
    rng = roll.state;
    if (roll.value < state.goldRate) {
      const which = randomStep(rng);
      rng = which.state;
      const index = Math.min(piece.cells.length - 1, Math.floor(which.value * piece.cells.length));
      piece = { ...piece, cells: piece.cells.map((c, i) => (i === index ? { ...c, gold: true as const } : c)) };
    }
  }
  return { piece, rng, nextPieceId: state.nextPieceId + 1 };
}

const posKey = (p: Position) => `${p.row}:${p.col}`;

export function createGame({ seed, config: overrides, source = naivePieceSource }: CreateGameOptions): GameState {
  const config = resolveConfig(overrides);
  let rng = seed >>> 0;
  let nextPieceId = 1;
  const tray: Piece[] = [];
  const board = emptyBoard(config.boardSize);
  for (let slot = 0; slot < config.trayCapacity; slot++) {
    const drawn = drawPiece({ rng, nextPieceId, moveCount: 0, board, tray, minWordLength: config.minWordLength, goldRate: config.goldRate, jokerRate: config.jokerRate }, source);
    tray.push(drawn.piece);
    rng = drawn.rng;
    nextPieceId = drawn.nextPieceId;
  }
  const state: GameState = {
    version: ENGINE_VERSION,
    seed: seed >>> 0,
    config,
    board,
    tray,
    rng,
    nextPieceId,
    score: 0,
    moveCount: 0,
    wordCount: 0,
    over: false,
    rescueUsed: false,
    assisted: false,
  };
  return { ...state, over: !hasAnyLegalPlacement(state) };
}

function cellsOf(piece: Piece, row: number, col: number): Position[] {
  return piece.cells.map((c) => ({ row: row + c.dr, col: col + c.dc }));
}

/** Parça bu konuma (sol üst köşe) sığıyor mu: tüm hücreler tahtada ve boş. */
export function canPlace(state: GameState, slot: number, row: number, col: number): boolean {
  const piece = state.tray[slot];
  if (!piece) return false;
  const size = state.config.boardSize;
  return cellsOf(piece, row, col).every(
    (p) => p.row >= 0 && p.col >= 0 && p.row < size && p.col < size && state.board[p.row]?.[p.col] === null,
  );
}

/** Bir yuvadaki parçanın tüm yasal konumları, satır sonra sütun sırasıyla. */
export function legalPlacements(state: GameState, slot: number): Position[] {
  const result: Position[] = [];
  for (let row = 0; row < state.config.boardSize; row++) {
    for (let col = 0; col < state.config.boardSize; col++) {
      if (canPlace(state, slot, row, col)) result.push({ row, col });
    }
  }
  return result;
}

/** Oyun sonu kuralı: tepsideki hiçbir parçanın yasal yerleşimi yoksa oyun biter. */
export function hasAnyLegalPlacement(state: GameState): boolean {
  for (let slot = 0; slot < state.tray.length; slot++) {
    for (let row = 0; row < state.config.boardSize; row++) {
      for (let col = 0; col < state.config.boardSize; col++) {
        if (canPlace(state, slot, row, col)) return true;
      }
    }
  }
  // Döndürme açıksa (#215) oyun, parçanın başka bir yönü sığdıkça bitmez.
  if (state.config.allowRotation) {
    for (let slot = 0; slot < state.tray.length; slot++) {
      let piece = state.tray[slot]!;
      for (let turn = 1; turn < 4; turn++) {
        piece = rotatePiece(piece);
        const turned = { ...state, tray: state.tray.map((p, i) => (i === slot ? piece : p)) };
        for (let row = 0; row < state.config.boardSize; row++) {
          for (let col = 0; col < state.config.boardSize; col++) {
            if (canPlace(turned, slot, row, col)) return true;
          }
        }
      }
    }
  }
  return false;
}

/**
 * Bir hamleyi atomik uygular: ya hamlenin tamamı geçerlidir ve yeni durum döner,
 * ya hiçbir şey değişmez ve sebep döner. Girdi durumu asla değiştirilmez.
 *
 * Sıra: yerleştir → kelimeleri bul → puanla → hücreleri sil (yerçekimi yok) →
 * kullanılan yuvayı yenile → oyun sonunu denetle.
 */
export function applyMove(
  state: GameState,
  move: Move,
  dictionary: Dictionary,
  source: PieceSource = naivePieceSource,
): MoveOutcome {
  if (state.over) return { ok: false, reason: "game-over" };
  const piece = state.tray[move.slot];
  if (!piece || !Number.isInteger(move.slot)) return { ok: false, reason: "bad-slot" };
  const size = state.config.boardSize;
  const placed = cellsOf(piece, move.row, move.col);
  if (placed.some((p) => p.row < 0 || p.col < 0 || p.row >= size || p.col >= size)) return { ok: false, reason: "out-of-bounds" };
  if (placed.some((p) => state.board[p.row]?.[p.col] !== null)) return { ok: false, reason: "occupied" };
  // Joker: harfi oyuncu seçer; seçilmeden hamle olmaz. Joker olmayan parçaya harf verilemez.
  const joker = isJokerPiece(piece);
  if (joker && !(typeof move.letter === "string" && [...move.letter].length === 1 && TURKISH_ALPHABET.includes(move.letter))) return { ok: false, reason: "joker-letter" };
  if (!joker && move.letter !== undefined) return { ok: false, reason: "bad-letter" };

  const board = state.board.map((row) => [...row]);
  piece.cells.forEach((cell, index) => {
    const p = placed[index]!;
    board[p.row]![p.col] = cell.letter === JOKER ? move.letter! : cell.letter;
  });

  // Altın harfler: konulan parçanınkiler tahtaya eklenir; altın harf içeren kelimenin puanı katlanır.
  const goldBefore = new Set(state.gold ?? []);
  piece.cells.forEach((cell, index) => {
    if (cell.gold) goldBefore.add(posKey(placed[index]!));
  });
  const multiplier = state.config.goldMultiplier ?? 1;
  const words = findWords(board, placed, dictionary, state.config).map((w) =>
    multiplier > 1 && w.cells.some((p) => goldBefore.has(posKey(p))) ? { ...w, points: w.points * multiplier, gold: true as const } : w,
  );
  const cleared = clearedCells(words);
  for (const p of cleared) {
    board[p.row]![p.col] = null;
    goldBefore.delete(posKey(p));
  }
  const points = scoreWords(words, state.config);
  const gold = [...goldBefore].sort();

  const others = state.tray.filter((_, slot) => slot !== move.slot);
  const drawn = drawPiece(
    { rng: state.rng, nextPieceId: state.nextPieceId, moveCount: state.moveCount + 1, board, tray: others, minWordLength: state.config.minWordLength, goldRate: state.config.goldRate, jokerRate: state.config.jokerRate },
    source,
  );
  const tray = state.tray.map((p, slot) => (slot === move.slot ? drawn.piece : p));

  const minShuffle = state.config.shuffleWordLength;
  const earned = minShuffle ? words.filter((w) => [...w.word].length >= minShuffle).length : 0;
  const shuffles = Math.min(state.config.maxShuffles ?? 0, (state.shuffles ?? 0) + earned);
  const next: GameState = {
    ...state,
    ...(minShuffle ? { shuffles } : {}),
    ...(state.config.goldRate || state.gold !== undefined || gold.length > 0 ? { gold } : {}),
    board,
    tray,
    rng: drawn.rng,
    nextPieceId: drawn.nextPieceId,
    score: state.score + points,
    moveCount: state.moveCount + 1,
    wordCount: state.wordCount + words.length,
    over: false,
  };
  const over = !hasAnyLegalPlacement(next);
  return { ok: true, state: { ...next, over }, result: { placed, words, cleared, points, over } };
}

export type RotateOutcome = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly reason: "bad-slot" | "game-over" | "disabled" };

/**
 * Döndürme (#215): tepsideki parçayı saat yönünde 90° döndürür. Hamle sayılmaz, bedeli yoktur, üreteci
 * değiştirmez (belirlenimci). Döndürme açıkken oyun sonu da parçaların her yönüne bakar: bir yön
 * sığıyorsa oyun bitmez.
 */
export function rotate(state: GameState, slot: number): RotateOutcome {
  if (!state.config.allowRotation) return { ok: false, reason: "disabled" };
  if (state.over) return { ok: false, reason: "game-over" };
  const piece = state.tray[slot];
  if (!piece || !Number.isInteger(slot)) return { ok: false, reason: "bad-slot" };
  const tray = state.tray.map((p, i) => (i === slot ? rotatePiece(p) : p));
  return { ok: true, state: { ...state, tray } };
}

export type ShuffleOutcome =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly reason: "no-shuffle" };

/**
 * Karıştırma (#215): kazanılmış bir hakla tepsideki bütün parçalar yeni çekilir. Tahta, skor ve hamle
 * sayısı değişmez; skor destekli olmaz. Oyun bitmişken de kullanılabilir (yeni parçalar sığabilir).
 * Belirlenimci: parçalar oyunun kendi üreteç durumundan çekilir, aynı durumdan aynı tepsi çıkar.
 */
export function shuffle(state: GameState, source: PieceSource = naivePieceSource): ShuffleOutcome {
  if (!state.shuffles || state.shuffles <= 0) return { ok: false, reason: "no-shuffle" };
  let rng = state.rng;
  let nextPieceId = state.nextPieceId;
  const tray: Piece[] = [];
  for (let slot = 0; slot < state.tray.length; slot++) {
    const drawn = drawPiece({ rng, nextPieceId, moveCount: state.moveCount, board: state.board, tray, minWordLength: state.config.minWordLength, goldRate: state.config.goldRate, jokerRate: state.config.jokerRate }, source);
    tray.push(drawn.piece);
    rng = drawn.rng;
    nextPieceId = drawn.nextPieceId;
  }
  const next: GameState = { ...state, tray, rng, nextPieceId, shuffles: state.shuffles - 1, over: false };
  return { ok: true, state: { ...next, over: !hasAnyLegalPlacement(next) } };
}

export type RescueOutcome =
  | { readonly ok: true; readonly state: GameState; readonly cleared: readonly Position[]; readonly slot: number; readonly at: Position }
  | { readonly ok: false; readonly reason: "not-over" | "already-used" };

/**
 * Kurtarma (#215): oyun bittiğinde, tepsideki bir parçanın sığması için silinmesi gereken
 * **en az** dolu hücreyi siler. Puan vermez, oyun başına bir kez kullanılır, skoru "destekli"
 * işaretler. Sonrasında en az bir yasal hamle kesin vardır (seçilen yer).
 *
 * Belirlenimci seçim: en az silinecek hücre; eşitlikte yuva, sonra satır, sonra sütun küçük olan.
 * Böylece aynı durum her cihazda ve sunucu replay'inde aynı hücreleri siler.
 *
 * Kurtarmayı kimin, hangi koşulla verdiği (doğrulanmış reklam ödülü ya da Premium) motorun
 * işi değildir; uygulama yalnız hak doğrulandıktan sonra çağırır (#209, #219).
 */
export function rescue(state: GameState): RescueOutcome {
  if (!state.over) return { ok: false, reason: "not-over" };
  if (state.rescueUsed) return { ok: false, reason: "already-used" };
  const size = state.config.boardSize;

  let best: { cost: number; slot: number; row: number; col: number; cells: Position[] } | null = null;
  state.tray.forEach((piece, slot) => {
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        const cells = cellsOf(piece, row, col);
        if (cells.some((p) => p.row >= size || p.col >= size)) continue;
        const occupied = cells.filter((p) => state.board[p.row]?.[p.col] !== null);
        if (!best || occupied.length < best.cost) best = { cost: occupied.length, slot, row, col, cells: occupied };
      }
    }
  });
  // Tepside en az bir parça vardır ve her parça boş tahtaya sığar; yine de savunmacı davran.
  if (!best) return { ok: false, reason: "not-over" };
  const chosen: { cost: number; slot: number; row: number; col: number; cells: Position[] } = best;

  const board = state.board.map((row) => [...row]);
  for (const p of chosen.cells) board[p.row]![p.col] = null;
  const next: GameState = { ...state, board, rescueUsed: true, assisted: true, over: false };
  return {
    ok: true,
    state: { ...next, over: !hasAnyLegalPlacement(next) },
    cleared: [...chosen.cells].sort((a, b) => a.row - b.row || a.col - b.col),
    slot: chosen.slot,
    at: { row: chosen.row, col: chosen.col },
  };
}
