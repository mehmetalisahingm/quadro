import { describe, expect, it } from "vitest";

import { shortWordHint } from "./hints";

const board = (rows: readonly string[]) => rows.map((r) => [...r].map((c) => (c === "." ? null : c)));
const E = Array(6).fill(".......") as string[];

describe("kısa kelime ipucu", () => {
  it("yatay ve dikey iki harfli kelimeyi bulur", () => {
    expect(shortWordHint(board(["AT.....", ...E]), [{ row: 0, col: 1 }])).toBe("AT");
    expect(shortWordHint(board(["E......", "L......", ...E.slice(1)]), [{ row: 1, col: 0 }])).toBe("EL");
  });

  it("daha uzun dizinin parçası olan iki harf ipucu vermez; tanınmayan ikili de", () => {
    expect(shortWordHint(board(["ATL....", ...E]), [{ row: 0, col: 1 }])).toBeNull();
    expect(shortWordHint(board(["QX.....", ...E]), [{ row: 0, col: 1 }])).toBeNull();
    expect(shortWordHint(board(["A......", ...E]), [{ row: 0, col: 0 }])).toBeNull();
  });

  it("yalnız yeni konan hücreden geçen dizilere bakar", () => {
    expect(shortWordHint(board(["AT.K...", ...E]), [{ row: 0, col: 3 }])).toBeNull();
  });
});
