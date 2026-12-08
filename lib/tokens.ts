import { useColorScheme } from "react-native";

import { useBrand } from "../hooks/use-brand";
import { brandPalette, type BrandedPalette } from "./brand";
import { colors, type Palette } from "./palette";

export { colors, type Palette } from "./palette";

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const radius = { sm: 6, md: 8, lg: 10, xl: 14 } as const;

export const MIN_TOUCH_TARGET = 44;

// PostScript names of the files in assets/fonts, embedded by the expo-font
// plugin: the same name works on iOS and Android.
export const fonts = {
  regular: "Figtree-Regular",
  medium: "Figtree-Medium",
  semibold: "Figtree-SemiBold",
} as const;

export function resolveColors(scheme: "light" | "dark" | null | undefined): Palette {
  return scheme === "dark" ? colors.dark : colors.light;
}

/** The palette of the screen: the phone's look (or the person's choice), dressed in the company's color. */
export function useTheme(): BrandedPalette {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const brand = useBrand((state) => state.colors);
  return brandPalette(scheme, brand);
}
