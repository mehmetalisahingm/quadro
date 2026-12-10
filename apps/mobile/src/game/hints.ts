import type { Board, Position } from "@quadro/words-engine";

/**
 * Kısa kelime ipucu (Mehmet, 10 Aralık: "3 harfte kalalım, ama 2 harfli kelime kurulunca 'en az 3 harf' ipucu
 * gösterelim"). Kural değişmez: iki harfli kelime silinmez. Hamle hiçbir kelime silmediyse ve yeni konan bir
 * harf, yan yana ya da alt alta tam olarak iki harfli bir kelimenin parçasıysa oyuncuya neden sayılmadığı söylenir.
 *
 * Liste projenin kendi yazdığı yaygın iki harfli kelimelerdir; yalnız ipucu içindir, sözlüğe girmez.
 */
export const TWO_LETTER_WORDS: ReadonlySet<string> = new Set(
  "AT İT EL ON SU ÜÇ İÇ AY EV OK OT ÖZ UN UÇ ÖN EŞ AŞ AV AZ AK AL AN AR AS AÇ AĞ BU DE EN ER ET İL İN İP İŞ İZ NE OL OY ÖÇ SE SÜ UR UY ÜN YE".split(" "),
);

/**
 * Yeni konan hücrelerden geçen, iki yanı boş (ya da kenar) iki harfli dizileri arar. Bulduğu ilk tanıdık
 * kelimeyi döner; yoksa null. Daha uzun bir dizinin parçası olan iki harf (ATLAS içindeki AT) ipucu vermez.
 */
export function shortWordHint(board: Board, placed: readonly Position[], words: ReadonlySet<string> = TWO_LETTER_WORDS): string | null {
  const size = board.length;
  const at = (row: number, col: number) => (row >= 0 && col >= 0 && row < size && col < size ? (board[row]?.[col] ?? null) : null);
  for (const p of placed) {
    for (const [dr, dc] of [
      [0, 1],
      [1, 0],
    ] as const) {
      // Dizinin başına git.
      let r = p.row;
      let c = p.col;
      while (at(r - dr, c - dc) !== null) {
        r -= dr;
        c -= dc;
      }
      let text = "";
      let rr = r;
      let cc = c;
      while (at(rr, cc) !== null) {
        text += at(rr, cc);
        rr += dr;
        cc += dc;
      }
      if ([...text].length === 2 && words.has(text)) return text;
    }
  }
  return null;
}
