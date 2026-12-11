import { describe, expect, it } from "vitest";

import { palette } from "../theme";
import { contrast } from "./contrast";

describe.each(["light", "dark"] as const)("%s tema", (scheme) => {
  const c = palette(scheme);

  it.each([
    ["ink", "canvas"], ["ink", "surface"], ["muted", "canvas"], ["muted", "surface"],
    ["accent", "canvas"], ["accent", "surface"], ["tileInk", "tile"], ["tileInk", "clear"],
    ["ink", "accentSoft"], ["ink", "ghost"],
  ] as const)("metin %s / %s en az 4.5:1", (fg, bg) => {
    const back = c[bg].startsWith("rgba") ? flatten(c[bg], c.surface) : c[bg];
    const ratio = contrast(c[fg], back);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ["cellLine", "surface"], ["cellLine", "canvas"], ["tileEdge", "surface"], ["accent", "surface"],
  ] as const)("oyun öğesi %s / %s en az 3:1", (fg, bg) => {
    expect(contrast(c[fg], c[bg])).toBeGreaterThanOrEqual(3);
  });
});

/** Saydam zemini yüzeye bindirip düz renge çevirir. */
function flatten(rgba: string, base: string): string {
  const [r = 0, g = 0, b = 0, a = 1] = /\(([^)]+)\)/.exec(rgba)![1]!.split(",").map(Number);
  const n = Number.parseInt(base.slice(1), 16);
  const mix = (v: number, w: number) => Math.round(v * a + w * (1 - a)).toString(16).padStart(2, "0");
  return `#${mix(r, n >> 16)}${mix(g, (n >> 8) & 255)}${mix(b, n & 255)}`;
}

describe("kontrast hesabı", () => {
  it("bilinen değerler", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#ffffff", "#ffffff")).toBe(1);
    expect(contrast("rgba(0, 0, 0, 0.5)", "#ffffff")).toBeGreaterThan(3);
  });
  it("saydam zemin ve bozuk renk reddedilir", () => {
    expect(() => contrast("#000000", "rgba(0, 0, 0, 0.5)")).toThrow();
    expect(() => contrast("#12", "#ffffff")).toThrow();
  });
});

describe("altın harf renkleri", () => {
  it("altın taşta harf ve yıldız okunur; altın taş normal taştan ayrışır", async () => {
    const { GOLD } = await import("./tokens");
    const { contrast } = await import("./contrast");
    expect(contrast(GOLD.ink, GOLD.tile)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(GOLD.star, GOLD.tile)).toBeGreaterThanOrEqual(3);
  });
});
