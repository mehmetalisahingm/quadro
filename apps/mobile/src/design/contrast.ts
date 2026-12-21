/** WCAG 2.2 göreli parlaklık ve kontrast oranı. `rgba(...)` renkler zemin üzerine bindirilir. */
type Rgb = { r: number; g: number; b: number };

function parse(color: string, base?: Rgb): Rgb {
  const rgba = /^rgba?\(([^)]+)\)$/.exec(color);
  if (rgba) {
    const [r = 0, g = 0, b = 0, a = 1] = rgba[1]!.split(",").map(Number);
    if (a < 1 && !base) throw new Error(`Saydam renk için zemin gerekli: ${color}`);
    return a < 1 && base ? { r: r * a + base.r * (1 - a), g: g * a + base.g * (1 - a), b: b * a + base.b * (1 - a) } : { r, g, b };
  }
  const n = Number.parseInt(color.slice(1), 16);
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error(`Tanınmayan renk: ${color}`);
  return { r: n >> 16, g: (n >> 8) & 255, b: n & 255 };
}

function luminance({ r, g, b }: Rgb): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** `fg` ile `bg` arasındaki oran (1–21). Saydam `fg`, `bg` üzerine bindirilir. */
export function contrast(fg: string, bg: string): number {
  const back = parse(bg);
  const a = luminance(parse(fg, back));
  const b = luminance(back);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
