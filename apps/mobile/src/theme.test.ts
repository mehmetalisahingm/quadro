import { describe, expect, it } from "vitest";

import { THEMES } from "./progress/missions";
import { palette, THEME_IDS } from "./theme";

/** WCAG göreli parlaklık ve kontrast oranı (yalnız #rrggbb). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x! + 0.05) / (y! + 0.05);
};

describe("temalar", () => {
  it("ilerleme mantığındaki her temanın paleti var", () => {
    expect(THEMES.map((t) => t.id)).toEqual([...THEME_IDS]);
  });

  for (const scheme of ["light", "dark"] as const) {
    for (const theme of THEME_IDS) {
      it(`${theme} / ${scheme}: vurgu metni ve taş harfi okunur (WCAG AA 4.5:1)`, () => {
        const p = palette(scheme, theme);
        expect(contrast(p.accent, p.canvas)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accent, p.surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.tileInk, p.tile)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it("bilinmeyen tema klasiğe düşer", () => {
    expect(palette("light", "yok")).toEqual(palette("light", "classic"));
  });
});
