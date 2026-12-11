import type { ColorSchemeName } from "react-native";

/**
 * Web'deki tokens.css ile aynı temel renkler ve grup renkleri (#214).
 *
 * Kurallar (`theme.test.ts` denetler): metin en az 4.5:1; hücre çizgisi, harf çerçevesi ve
 * önizleme çerçevesi gibi oyun öğeleri zemine karşı en az 3:1 (WCAG 1.4.11). Durumlar yalnız
 * renkle anlatılmaz: konabilir hücre düz, önizleme kesikli çerçeve; harfli hücre çerçeveli.
 */
export type Palette = {
  canvas: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  /** Tahta hücresi çizgisi: zemine karşı en az 3:1. */
  cellLine: string;
  accent: string;
  accentSoft: string;
  tile: string;
  tileInk: string;
  /** Harf karesinin çerçevesi; açık temada sarı kare zeminden yalnız parlaklıkla ayrılmaz. */
  tileEdge: string;
  ghost: string;
  clear: string;
};

/** Seviyeyle açılan ücretsiz temalar (#217). Satın alınmaz; yalnız vurgu ve taş renkleri değişir. */
export type ThemeId = "classic" | "sea" | "forest" | "night";
export const THEME_IDS: readonly ThemeId[] = ["classic", "sea", "forest", "night"];

type Accent = Pick<Palette, "accent" | "accentSoft" | "ghost" | "tile" | "tileInk">;
const THEME_ACCENTS: Readonly<Record<Exclude<ThemeId, "classic">, { light: Accent; dark: Accent }>> = {
  sea: {
    light: { accent: "#1f5fa8", accentSoft: "rgba(31, 95, 168, 0.12)", ghost: "rgba(31, 95, 168, 0.22)", tile: "#a9d6f5", tileInk: "#0b2a44" },
    dark: { accent: "#7cb7f0", accentSoft: "rgba(124, 183, 240, 0.18)", ghost: "rgba(124, 183, 240, 0.35)", tile: "#a9d6f5", tileInk: "#0b2a44" },
  },
  forest: {
    light: { accent: "#2f6b2f", accentSoft: "rgba(47, 107, 47, 0.12)", ghost: "rgba(47, 107, 47, 0.22)", tile: "#bfe0a5", tileInk: "#1d3a12" },
    dark: { accent: "#8fd18a", accentSoft: "rgba(143, 209, 138, 0.18)", ghost: "rgba(143, 209, 138, 0.35)", tile: "#bfe0a5", tileInk: "#1d3a12" },
  },
  night: {
    light: { accent: "#5a3ea6", accentSoft: "rgba(90, 62, 166, 0.12)", ghost: "rgba(90, 62, 166, 0.22)", tile: "#d9ccf7", tileInk: "#2a1a55" },
    dark: { accent: "#b49cf2", accentSoft: "rgba(180, 156, 242, 0.18)", ghost: "rgba(180, 156, 242, 0.35)", tile: "#d9ccf7", tileInk: "#2a1a55" },
  },
};

export const isThemeId = (value: string): value is ThemeId => (THEME_IDS as readonly string[]).includes(value);

export function palette(scheme: ColorSchemeName | null | undefined, theme: string = "classic"): Palette {
  const base = basePalette(scheme);
  if (!isThemeId(theme) || theme === "classic") return base;
  return { ...base, ...THEME_ACCENTS[theme][scheme === "dark" ? "dark" : "light"] };
}

function basePalette(scheme: ColorSchemeName | null | undefined): Palette {
  return scheme === "dark"
    ? {
        canvas: "#15171c",
        surface: "#1e2128",
        ink: "#ecebe6",
        muted: "#a2a4ac",
        line: "#343842",
        cellLine: "#6b717d",
        accent: "#5bbcc3",
        accentSoft: "rgba(91, 188, 195, 0.18)",
        tile: "#f2cf62",
        tileInk: "#332700",
        tileEdge: "#f2cf62",
        ghost: "rgba(91, 188, 195, 0.35)",
        clear: "#8ac79a",
      }
    : {
        canvas: "#f6f3ee",
        surface: "#fffefb",
        ink: "#20242d",
        muted: "#696b73",
        line: "#d9d4cc",
        cellLine: "#8f8a82",
        accent: "#096a72",
        accentSoft: "rgba(9, 106, 114, 0.12)",
        tile: "#f2cf62",
        tileInk: "#332700",
        tileEdge: "#a3801c",
        ghost: "rgba(9, 106, 114, 0.22)",
        clear: "#8ac79a",
      };
}
