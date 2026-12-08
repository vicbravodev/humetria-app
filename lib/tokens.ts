import { useColorScheme } from "react-native";

export interface Palette {
  primary: string;
  primaryForeground: string;
  background: string;
  foreground: string;
  card: string;
  mutedForeground: string;
  border: string;
}

export const colors = {
  light: {
    primary: "#0B7A6F",
    primaryForeground: "#FFFFFF",
    background: "#FBFDFC",
    foreground: "#14211F",
    card: "#FFFFFF",
    mutedForeground: "#56635F",
    border: "#DCE5E2",
  },
  dark: {
    primary: "#3CCFBD",
    primaryForeground: "#0F1716",
    background: "#0F1716",
    foreground: "#F1FAF8",
    card: "#141E1C",
    mutedForeground: "#9DAEAA",
    border: "#26332F",
  },
} as const satisfies Record<"light" | "dark", Palette>;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const radius = { sm: 6, md: 8, lg: 10, xl: 14 } as const;

export const MIN_TOUCH_TARGET = 44;

// Names match the @expo-google-fonts/figtree exports. Until the font is
// loaded the platform falls back to its system sans-serif.
export const fonts = {
  regular: "Figtree_400Regular",
  medium: "Figtree_500Medium",
  semibold: "Figtree_600SemiBold",
  bold: "Figtree_700Bold",
} as const;

export function resolveColors(scheme: "light" | "dark" | null | undefined): Palette {
  return scheme === "dark" ? colors.dark : colors.light;
}

export function useTheme(): Palette {
  return resolveColors(useColorScheme());
}
