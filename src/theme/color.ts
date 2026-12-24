// Pomocnicze funkcje kolorów (czyste) — tokeny pochodne akcentu liczone z jednego koloru bazowego.
type Rgb = [number, number, number];

const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const toHex = (c: Rgb) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

/** Mieszanie z kolorem `to` w proporcji `t` (0 = hex, 1 = to). */
export const mix = (hex: string, to: string, t: number) => {
  const a = parse(hex);
  const b = parse(to);
  return toHex(a.map((v, i) => v + (b[i] - v) * t) as Rgb);
};

const lum = (hex: string) => {
  const [r, g, b] = parse(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrastWithWhite = (hex: string) => 1.05 / (lum(hex) + 0.05);

export function lightenForDarkBackground(hex: string, background: string): string {
  const threshold = 4.5 * (lum(background) + 0.05);
  let color = hex;
  for (let i = 1; i <= 100 && lum(color) + 0.05 < threshold; i++) {
    color = mix(hex, '#FFFFFF', i / 100);
  }
  return color;
}

/** Przyciemnia kolor, aż biały tekst na nim ma kontrast >= `min`. */
export function darkenForWhiteText(hex: string, min = 4.5): string {
  let c = hex;
  for (let i = 0; i < 20 && contrastWithWhite(c) < min; i++) c = mix(c, '#000000', 0.08);
  return c;
}
