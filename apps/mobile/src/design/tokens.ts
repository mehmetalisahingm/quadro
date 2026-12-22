/**
 * Quadro Words ölçü dili (#214). Bileşenler sabit sayı yerine bunları kullanır; web'deki
 * docs/DESIGN_SYSTEM.md ile aynı aile. Renkler `theme.ts` içinde.
 */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 16, lg: 20, pill: 999 } as const;
/** Android erişilebilirlik rehberi: dokunma hedefi en az 48 dp. */
export const TOUCH_MIN = 48;
/** Altın harf (#215): normal taştan (sarı) ayrışan koyu altın; harf rengi AA kontrastlı. Tema değiştirmez. */
export const GOLD = { tile: "#e8a317", edge: "#8a5a00", ink: "#2b1a00", star: "#5a3a00" } as const;
export const type = {
  caption: { fontSize: 12, lineHeight: 16 },
  body: { fontSize: 14, lineHeight: 20 },
  label: { fontSize: 15, lineHeight: 20, fontWeight: "700" },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "700" },
  score: { fontSize: 32, lineHeight: 38, fontWeight: "700", fontVariant: ["tabular-nums"] },
} as const;
/** Hareket süreleri (ms). "Hareketi azalt" açıkken animasyonlar atlanır. */
export const motion = { quick: 120, base: 180, emphasis: 240 } as const;
/** Desteklenen genişlik aralığı (dp): 320 telefon, 480 büyük telefon; tablette içerik 520'de durur. */
export const layout = { minWidth: 320, contentMax: 520 } as const;
