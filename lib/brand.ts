import { isRecord } from "./guards";
import { colors, type Palette } from "./palette";

/** One look of the company's color, already at 4.5:1 by the server (`registro-e-inicio.md` §1, `company.colors`). */
export interface BrandTone {
  primary: string;
  onPrimary: string;
  soft: string;
}

/** The color as the company picked it, for a band with text on it, and the text that reads best there. */
export interface BrandBand {
  color: string;
  onColor: string;
}

export interface CompanyColors {
  light: BrandTone;
  dark: BrandTone;
  band?: BrandBand;
}

/** The palette with the company's color, and the band on top of Hoy with its text. */
export interface BrandedPalette extends Palette {
  band: string;
  onBand: string;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

function channel(hex: string, index: number): number {
  return Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
}

/** `a` mixed with `b`, `share` of `b` (0 to 1). */
export function mix(a: string, b: string, share: number): string {
  const parts = [0, 1, 2].map((index) => {
    const value = Math.round(channel(a, index) * (1 - share) + channel(b, index) * share);
    return value.toString(16).padStart(2, "0");
  });
  return `#${parts.join("")}`;
}

/** Relative luminance (WCAG), from 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const [r, g, b] = [0, 1, 2].map((index) => {
    const value = channel(hex, index) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function isTone(value: unknown): value is BrandTone {
  return (
    isRecord(value) &&
    [value["primary"], value["onPrimary"], value["soft"]].every((color) => typeof color === "string" && HEX.test(color))
  );
}

/** The colors the API sends, or null: then the app looks like Humetría. */
function isBand(value: unknown): value is BrandBand {
  return isRecord(value) && [value["color"], value["onColor"]].every((color) => typeof color === "string" && HEX.test(color));
}

export function companyColors(value: unknown): CompanyColors | null {
  if (!isRecord(value)) return null;
  const { light, dark, band } = value;
  if (!isTone(light) || !isTone(dark)) return null;
  return isBand(band) ? { light, dark, band } : { light, dark };
}

/**
 * The look of the company: its color on the buttons, the links and the band on top; Humetría's neutral surfaces around it.
 * In the dark look the band is the company's own color made dark (never a gray), so white reads on it.
 */
export function brandPalette(scheme: "light" | "dark", brand: CompanyColors | null): BrandedPalette {
  const base = colors[scheme];
  if (brand === null) {
    const band = scheme === "light" ? colors.light.primary : mix(colors.light.primary, "#000000", 0.45);
    return { ...base, band, onBand: colors.light.primaryForeground };
  }
  const tone = brand[scheme];
  // The band keeps the color as picked (a lime stays lime, with dark text); older servers send only the readable one.
  const picked = brand.band ?? { color: brand.light.primary, onColor: brand.light.onPrimary };
  const lightColor = luminance(picked.color) > 0.4;
  const band = scheme === "light" ? picked.color : mix(picked.color, "#000000", lightColor ? 0.7 : 0.45);
  const onBand = scheme === "light" ? picked.onColor : "#ffffff";
  return {
    ...base,
    primary: tone.primary,
    primaryForeground: tone.onPrimary,
    accent: tone.soft,
    secondaryContainer: tone.soft,
    onSecondaryContainer: scheme === "light" && !lightColor ? tone.primary : base.foreground,
    band,
    onBand,
  };
}
