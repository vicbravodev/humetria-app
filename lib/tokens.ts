import { useColorScheme } from "react-native";

export interface Palette {
  primary: string;
  primaryForeground: string;
  background: string;
  foreground: string;
  card: string;
  mutedForeground: string;
  border: string;
  separator: string;
  accent: string;
  warning: string;
  warningForeground: string;
  danger: string;
  dangerBackground: string;
  surface: string;
  container: string;
  containerHigh: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
}

export const colors = {
  light: {
    primary: "#0B7A6F",
    primaryForeground: "#FFFFFF",
    background: "#F2F6F5",
    foreground: "#14211F",
    card: "#FFFFFF",
    mutedForeground: "#56635F",
    border: "#DCE5E2",
    separator: "#E3EAE7",
    accent: "#E5F1EE",
    warning: "#F6EEDC",
    warningForeground: "#7A5714",
    danger: "#B3261E",
    dangerBackground: "#FBE7E4",
    surface: "#F5FAF8",
    container: "#E9F0EE",
    containerHigh: "#DFE8E5",
    secondaryContainer: "#CFE8E2",
    onSecondaryContainer: "#05201C",
  },
  dark: {
    primary: "#3CCFBD",
    primaryForeground: "#0F1716",
    background: "#0B1211",
    foreground: "#F1FAF8",
    card: "#162120",
    mutedForeground: "#9DAEAA",
    border: "#26332F",
    separator: "#24312E",
    accent: "#213330",
    warning: "#33291A",
    warningForeground: "#E9C886",
    danger: "#FF8A7A",
    dangerBackground: "#3A2220",
    surface: "#0F1716",
    container: "#18221F",
    containerHigh: "#22302C",
    secondaryContainer: "#1F4A43",
    onSecondaryContainer: "#B8F5EC",
  },
} as const satisfies Record<"light" | "dark", Palette>;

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

export function useTheme(): Palette {
  return resolveColors(useColorScheme());
}
