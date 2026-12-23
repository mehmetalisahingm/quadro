import { describe, expect, it } from "vitest";

import { endlessBest } from "./best";

describe("Sonsuz rekoru", () => {
  it("süren Sonsuz oyun rekoru geçtiyse onun puanını gösterir", () => {
    expect(endlessBest(0, { score: 1360, assisted: false })).toBe(1360);
    expect(endlessBest(2000, { score: 1360, assisted: false })).toBe(2000);
  });

  it("destekli oyunu ve olmayan oyunu saymaz", () => {
    expect(endlessBest(500, { score: 1360, assisted: true })).toBe(500);
    expect(endlessBest(500, null)).toBe(500);
  });
});
