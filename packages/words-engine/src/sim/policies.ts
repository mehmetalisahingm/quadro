import type { Cell, Position } from "../board";
import type { PrefixDictionary } from "../dictionary";
import { TURKISH_ALPHABET } from "../dictionary";
import { canPlace, type GameState, type Move } from "../game";
import { isJokerPiece, JOKER } from "../pieces";
import type { Random } from "../random";
import { clearedCells, findWords, scoreWords, type Dictionary } from "../words";

/**
 * Simülasyon botları (#206). Üretici dengesini ölçmek için farklı oyuncu tiplerini temsil eder;
 * oyun içinde kullanılmaz. Hepsi belirlenimcidir: aynı durum ve aynı bot rastgeleliği aynı hamleyi verir.
 */
export type PolicyContext = { readonly dictionary: PrefixDictionary; readonly random: Random };
export type Policy = { readonly name: PolicyName; choose(state: GameState, context: PolicyContext): Move | null };
export type PolicyName = "random" | "greedy" | "builder";

export function legalMoves(state: GameState): Move[] {
  const moves: Move[] = [];
  const size = state.config.boardSize;
  state.tray.forEach((piece, slot) => {
    // Joker (#215): bot her harfi ayrı hamle sayar.
    const letters = isJokerPiece(piece) ? [...TURKISH_ALPHABET] : [undefined];
    for (let row = 0; row < size; row++)
      for (let col = 0; col < size; col++)
        if (canPlace(state, slot, row, col)) for (const letter of letters) moves.push(letter ? { slot, row, col, letter } : { slot, row, col });
  });
  return moves;
}

export type Evaluation = { readonly move: Move; readonly points: number; readonly words: number; readonly mobility: number; readonly prefix: number };

/**
 * Bir hamlenin sonucunu tepsi yenilenmeden önce hesaplar: puan, silinen kelime, kalan iki parçanın
 * yasal yer sayısı (hareket alanı) ve isteğe bağlı olarak önek puanı.
 */
export function evaluateMove(state: GameState, move: Move, dictionary: Dictionary & Partial<Pick<PrefixDictionary, "hasPrefix">>, withPrefix: boolean): Evaluation {
  const piece = state.tray[move.slot]!;
  const board: Cell[][] = state.board.map((row) => [...row]);
  const placed: Position[] = piece.cells.map((c) => ({ row: move.row + c.dr, col: move.col + c.dc }));
  piece.cells.forEach((c, index) => {
    const p = placed[index]!;
    board[p.row]![p.col] = c.letter === JOKER ? (move.letter ?? "A") : c.letter;
  });
  const words = findWords(board, placed, dictionary, state.config);
  const points = scoreWords(words, state.config);

  let prefix = 0;
  if (withPrefix && dictionary.hasPrefix && words.length === 0) prefix = prefixScore(board, placed, dictionary.hasPrefix, state.config.boardSize);

  for (const p of clearedCells(words)) board[p.row]![p.col] = null;
  const after: GameState = { ...state, board };
  let mobility = 0;
  const size = state.config.boardSize;
  state.tray.forEach((_, slot) => {
    if (slot === move.slot) return;
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) if (canPlace(after, slot, row, col)) mobility++;
  });
  return { move, points, words: words.length, mobility, prefix };
}

/** Yeni hücre içeren yatay/dikey dizilerden sözlükte bir kelimenin başı olanlar: uzunlukları toplamı. */
function prefixScore(board: Cell[][], placed: readonly Position[], hasPrefix: (p: string) => boolean, size: number): number {
  let score = 0;
  const lines = new Set<string>();
  for (const p of placed) {
    lines.add(`h${p.row}`);
    lines.add(`v${p.col}`);
  }
  const placedKeys = new Set(placed.map((p) => `${p.row}:${p.col}`));
  for (const line of lines) {
    const horizontal = line[0] === "h";
    const index = Number(line.slice(1));
    let run = "";
    let touches = false;
    const flush = () => {
      if (run.length >= 2 && touches && hasPrefix(run)) score += run.length;
      run = "";
      touches = false;
    };
    for (let offset = 0; offset < size; offset++) {
      const row = horizontal ? index : offset;
      const col = horizontal ? offset : index;
      const cell = board[row]?.[col] ?? null;
      if (cell === null) {
        flush();
        continue;
      }
      run += cell;
      if (placedKeys.has(`${row}:${col}`)) touches = true;
    }
    flush();
  }
  return score;
}

function pickBest(evaluations: readonly Evaluation[], score: (e: Evaluation) => number, random: Random): Move | null {
  if (evaluations.length === 0) return null;
  let best = -Infinity;
  let top: Evaluation[] = [];
  for (const e of evaluations) {
    const value = score(e);
    if (value > best) {
      best = value;
      top = [e];
    } else if (value === best) top.push(e);
  }
  return top[Math.floor(random() * top.length)]!.move;
}

/** Rastgele: yasal hamlelerden eşit olasılıkla biri. Dikkatsiz oyuncunun alt sınırı. */
export const randomPolicy: Policy = {
  name: "random",
  choose(state, { random }) {
    const moves = legalMoves(state);
    return moves.length === 0 ? null : moves[Math.floor(random() * moves.length)]!;
  },
};

/** Açgözlü ("makul oyuncu"): en çok puan; eşitlikte tahtada en çok yer bırakan hamle. */
export const greedyPolicy: Policy = {
  name: "greedy",
  choose(state, { dictionary, random }) {
    const evaluations = legalMoves(state).map((move) => evaluateMove(state, move, dictionary, false));
    return pickBest(evaluations, (e) => e.points * 1000 + e.mobility, random);
  },
};

/** Kurucu: puanın yanında sözlükte bir kelimenin başı olan diziler kurmayı ve yer bırakmayı ödüllendirir. */
export const builderPolicy: Policy = {
  name: "builder",
  choose(state, { dictionary, random }) {
    const evaluations = legalMoves(state).map((move) => evaluateMove(state, move, dictionary, true));
    return pickBest(evaluations, (e) => e.points * 1000 + e.prefix * 20 + e.mobility, random);
  },
};

export const POLICIES: Readonly<Record<PolicyName, Policy>> = { random: randomPolicy, greedy: greedyPolicy, builder: builderPolicy };
