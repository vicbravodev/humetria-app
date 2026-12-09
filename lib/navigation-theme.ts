import { DarkTheme, DefaultTheme, type Theme } from "expo-router";

import type { Palette } from "./palette";

/**
 * The navigator's colors: what it paints behind a screen while it slides or fades in. Without it the navigator uses
 * its own white, which flashes between screens in dark mode.
 */
export function navigationTheme(
  scheme: "light" | "dark",
  palette: Palette,
): Theme {
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  return {
    ...base,
    dark: scheme === "dark",
    colors: {
      ...base.colors,
      primary: palette.primary,
      background: palette.background,
      card: palette.background,
      text: palette.foreground,
      border: palette.border,
    },
  };
}
