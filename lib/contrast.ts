import { mix } from "./brand";

function channel(hex: string, index: number): number {
  const value = Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
}

/** WCAG 2's contrast ratio of two colors («#RRGGBB»), 1 to 21. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

/**
 * `color` as text on `surface`, at `min`:1 at least: kept when it already reads, otherwise mixed toward white on a dark surface
 * (black on a light one) only as much as it takes, so it keeps the company's hue. The action's color is measured on the page;
 * a raised surface (the dark dialog, a tonal button) can sit closer to it.
 */
export function readableOn(color: string, surface: string, min: number = 4.5): string {
  if (contrast(color, surface) >= min) return color;
  const toward = luminance(surface) < 0.18 ? "#FFFFFF" : "#000000";
  for (let share = 0.02; share <= 1; share += 0.02) {
    const out = mix(color, toward, share);
    if (contrast(out, surface) >= min) return out;
  }
  return toward;
}
