import { isRecord } from "./guards";
import { ANDROID_SIGNALS, HUMETRIA, IOS, type Palette } from "./palette";
import { fidelityPalettes, toneOf } from "./tone";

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

/** The palette with the company's color, and the band on top of Hoy (and the badge) with its text. */
export interface BrandedPalette extends Palette {
  band: string;
  onBand: string;
  /** The part of the h still to fill, on the band. */
  bandTrack: string;
  dark: boolean;
}

export type Platform = "ios" | "android";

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

const JADE: CompanyColors = {
  light: { primary: HUMETRIA.color, onPrimary: HUMETRIA.onColor, soft: HUMETRIA.soft },
  dark: { primary: HUMETRIA.darkPrimary, onPrimary: HUMETRIA.darkOnPrimary, soft: HUMETRIA.darkSoft },
  band: { color: HUMETRIA.color, onColor: HUMETRIA.onColor },
};

function withAliases(roles: Omit<Palette, LegacyRole>): Palette {
  return {
    ...roles,
    primary: roles.acc,
    primaryForeground: roles.onAcc,
    background: roles.page,
    foreground: roles.ink,
    mutedForeground: roles.ink2,
    border: roles.line,
    separator: roles.line,
    accent: roles.soft,
    warning: roles.warnBg,
    warningForeground: roles.warn,
    dangerBackground: roles.dangerBg,
    surface: roles.page,
    container: roles.fill,
    containerHigh: roles.fill,
    secondaryContainer: roles.soft,
    onSecondaryContainer: roles.onSoft,
  };
}

type LegacyRole =
  | "primary" | "primaryForeground" | "background" | "foreground" | "mutedForeground" | "border" | "separator" | "accent" | "warning"
  | "warningForeground" | "dangerBackground" | "surface" | "container" | "containerHigh" | "secondaryContainer" | "onSecondaryContainer";

/** The band in the dark look: the company's color at tone 27, so its own hue stays and white (or its light tone) reads on it. */
function darkBand(picked: string): string {
  const { primary } = fidelityPalettes(picked);
  return primary(27);
}

/**
 * The look of the company on iPhone: its color on the action and the band, the system's grays around it. The action is the
 * one the server measured at 4.5:1; the band keeps the color as picked.
 */
function iosPalette(scheme: "light" | "dark", brand: CompanyColors): BrandedPalette {
  const tone = brand[scheme];
  const picked = brand.band ?? { color: brand.light.primary, onColor: brand.light.onPrimary };
  const band = scheme === "light" ? picked.color : darkBand(picked.color);
  const onBand = scheme === "light" ? picked.onColor : "#FFFFFF";
  const { primary } = fidelityPalettes(picked.color);
  const onSoft = scheme === "light" ? tone.primary : primary(88);
  return { ...withAliases({ ...IOS[scheme], acc: tone.primary, onAcc: tone.onPrimary, soft: tone.soft, onSoft }), band, onBand, bandTrack: mix(band, onBand, 0.22), dark: scheme === "dark" };
}

/**
 * Android's look: Material 3's Fidelity scheme from the company's color. The seed stays on the band (primaryContainer) and the
 * action is its tone 40 (80 in the dark), so a lime or a yellow still reads; the neutrals take the seed's hue.
 */
function androidPalette(scheme: "light" | "dark", brand: CompanyColors): BrandedPalette {
  const seed = (brand.band ?? { color: brand.light.primary }).color;
  const { primary, secondary, neutral, neutralVariant } = fidelityPalettes(seed);
  const signals = ANDROID_SIGNALS[scheme];
  if (scheme === "light") {
    const band = seed;
    const onBand = toneOf(seed) > 60 ? primary(15) : "#FFFFFF";
    const roles = {
      page: neutral(98), card: "#FFFFFF", low: neutral(96), fill: neutral(94), ink: neutral(10), ink2: neutralVariant(30), ink3: neutralVariant(45),
      line: neutralVariant(80), outline: neutralVariant(50), acc: primary(40), onAcc: "#FFFFFF", soft: secondary(90), onSoft: secondary(10), nav: neutral(94),
      glass: neutral(94), glassEdge: neutralVariant(80), ...signals,
    };
    return { ...withAliases(roles), band, onBand, bandTrack: mix(band, onBand, 0.16), dark: false };
  }
  const band = primary(27);
  const onBand = primary(92);
  const roles = {
    page: neutral(6), card: neutral(12), low: neutral(10), fill: neutral(17), ink: neutral(90), ink2: neutralVariant(80), ink3: neutralVariant(60),
    line: neutralVariant(30), outline: neutralVariant(60), acc: primary(80), onAcc: primary(20), soft: secondary(30), onSoft: secondary(90), nav: neutral(12),
    glass: neutral(17), glassEdge: neutralVariant(30), ...signals,
  };
  return { ...withAliases(roles), band, onBand, bandTrack: mix(band, onBand, 0.2), dark: true };
}

/** The look of the company on this platform, in the light or the dark look; Humetría's jade when the company set no color. */
export function brandPalette(scheme: "light" | "dark", brand: CompanyColors | null, platform: Platform = "ios"): BrandedPalette {
  const colors = brand ?? JADE;
  return platform === "android" ? androidPalette(scheme, colors) : iosPalette(scheme, colors);
}
