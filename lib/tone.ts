/*
 * Material 3 tones without a color library: a color's tone is its CIELAB lightness (L*, 0 black to 100 white), as in
 * HCT, and its hue and chroma are read in CIELAB's LCh. Close enough to Material's own palettes to give Android the roles of
 * the Fidelity scheme from the company's color (`docs/design-system`, «Color: roles que salen del color de la empresa»).
 */

interface Lch {
  l: number;
  c: number;
  h: number;
}

const WHITE = { x: 0.95047, y: 1, z: 1.08883 };

function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function gamma(value: number): number {
  const out = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
  return Math.round(out * 255);
}

function labF(t: number): number {
  return t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
}

function labFInverse(t: number): number {
  return t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27);
}

function channels(hex: string): [number, number, number] {
  const at = (index: number) => Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  return [at(0), at(1), at(2)];
}

/** A color («#RRGGBB») in LCh: lightness 0 to 100, chroma, hue in degrees. */
export function toLch(hex: string): Lch {
  const [red, green, blue] = channels(hex);
  const [r, g, b] = [linear(red), linear(green), linear(blue)];
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / WHITE.x;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / WHITE.z;
  const [fx, fy, fz] = [labF(x), labF(y), labF(z)];
  const l = 116 * fy - 16;
  const a = 500 * (fx - fy);
  const bb = 200 * (fy - fz);
  const h = (Math.atan2(bb, a) * 180) / Math.PI;
  return { l, c: Math.hypot(a, bb), h: h < 0 ? h + 360 : h };
}

/** The sRGB channels of an LCh color, unclamped: outside 0 to 1 means the screen cannot show it. */
function rgbOf({ l, c, h }: Lch): [number, number, number] {
  const radians = (h * Math.PI) / 180;
  const fy = (l + 16) / 116;
  const fx = fy + (c * Math.cos(radians)) / 500;
  const fz = fy - (c * Math.sin(radians)) / 200;
  const x = labFInverse(fx) * WHITE.x;
  const y = l > 8 ? fy ** 3 : l / (24389 / 27);
  const z = labFInverse(fz) * WHITE.z;
  return [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z];
}

const inGamut = (rgb: [number, number, number]) => rgb.every((value) => value >= -0.0001 && value <= 1.0001);

function hexOf(rgb: [number, number, number]): string {
  return `#${rgb.map((value) => gamma(Math.min(1, Math.max(0, value))).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/**
 * The color of `hue` and `chroma` at `tone`: the tone is kept exactly and the chroma lowered until the screen can show it, as
 * Material does, so a tone 40 of a lime is a dark olive and not a dirty lime.
 */
export function atTone(hue: number, chroma: number, tone: number): string {
  let low = 0;
  let high = chroma;
  if (inGamut(rgbOf({ l: tone, c: chroma, h: hue }))) return hexOf(rgbOf({ l: tone, c: chroma, h: hue }));
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2;
    if (inGamut(rgbOf({ l: tone, c: middle, h: hue }))) low = middle;
    else high = middle;
  }
  return hexOf(rgbOf({ l: tone, c: low, h: hue }));
}

/** A tonal palette: the same hue and chroma, at any tone. */
export type TonalPalette = (tone: number) => string;

export function palette(hue: number, chroma: number): TonalPalette {
  return (tone) => atTone(hue, chroma, tone);
}

/** The five palettes of Material's Fidelity scheme from one seed: the seed's chroma stays in the primary one. */
export function fidelityPalettes(seed: string) {
  const { c, h } = toLch(seed);
  return {
    primary: palette(h, c),
    secondary: palette(h, Math.max(c - 32, c * 0.5) * 0.45),
    neutral: palette(h, Math.min(c / 8, 4)),
    neutralVariant: palette(h, Math.min(c / 8 + 4, 10)),
  };
}

/** The tone (L*) of a color, 0 to 100. */
export function toneOf(hex: string): number {
  return toLch(hex).l;
}
