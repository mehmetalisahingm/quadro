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

export function palette(scheme: ColorSchemeName | null | undefined): Palette {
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
