import { Platform, type TextStyle, useColorScheme } from "react-native";

import { useBrand } from "../hooks/use-brand";
import { brandPalette, type BrandedPalette } from "./brand";

export type { Palette } from "./palette";

const ANDROID = Platform.OS === "android";

/** Spaces: 4 · 8 · 12 · 16 · 20 · 24 · 32, the same on both platforms. */
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

/**
 * Corners (canvas «Forma»): iPhone rounds more, concentric with its screen; Android follows Material 3 Expressive.
 * cell: a box of the card · card · group: a list group · sheet · dialog.
 */
export const radius = ANDROID
  ? ({ sm: 6, md: 8, lg: 12, xl: 16, cell: 12, card: 20, group: 20, sheet: 28, dialog: 28, note: 12 } as const)
  : ({ sm: 6, md: 8, lg: 12, xl: 16, cell: 14, card: 24, group: 26, sheet: 44, dialog: 34, note: 16 } as const);

export const MIN_TOUCH_TARGET = 44;

/**
 * Humetría's letter is only for hours and figures (tabular): it is the signature of the brand. Everything else is the
 * system's letter (SF Pro on iPhone, Roboto on Android), which follows the person's text size. PostScript names of the
 * files in assets/fonts, embedded by the expo-font plugin: the same name works on iOS and Android.
 */
export const fonts = {
  regular: "Figtree-Regular",
  medium: "Figtree-Medium",
  semibold: "Figtree-SemiBold",
  bold: "Figtree-Bold",
  extrabold: "Figtree-ExtraBold",
} as const;

const tabular: TextStyle = { fontVariant: ["tabular-nums"] };

/** The figures: the clock of Hoy, the stamp, a summary, a cell of the card, a column of Semana. */
export const figures = {
  clock: { fontFamily: fonts.bold, fontSize: 64, lineHeight: 66, letterSpacing: -1.5, ...tabular },
  stamp: { fontFamily: fonts.extrabold, fontSize: 54, lineHeight: 56, letterSpacing: -1.5, ...tabular },
  summary: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 44, letterSpacing: -0.6, ...tabular },
  big: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.5, ...tabular },
  cell: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 26, letterSpacing: -0.3, ...tabular },
  column: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, ...tabular },
} as const satisfies Record<string, TextStyle>;

/**
 * The system's text styles. iPhone: Dynamic Type (large title, title 2, body, subhead, footnote). Android: Material 3's
 * scale (headline M, title L, body L, body M, label L).
 */
export const type = ANDROID
  ? ({
      largeTitle: { fontSize: 28, lineHeight: 36, fontWeight: "400" },
      title: { fontSize: 22, lineHeight: 28, fontWeight: "400" },
      headline: { fontSize: 16, lineHeight: 24, fontWeight: "500" },
      body: { fontSize: 16, lineHeight: 24, fontWeight: "400" },
      subhead: { fontSize: 14, lineHeight: 20, fontWeight: "400" },
      label: { fontSize: 14, lineHeight: 20, fontWeight: "500" },
      footnote: { fontSize: 12, lineHeight: 16, fontWeight: "400" },
      caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
    } as const)
  : ({
      largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: "700" },
      title: { fontSize: 22, lineHeight: 28, fontWeight: "700" },
      headline: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
      body: { fontSize: 17, lineHeight: 22, fontWeight: "400" },
      subhead: { fontSize: 15, lineHeight: 20, fontWeight: "400" },
      label: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
      footnote: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
      caption: { fontSize: 12, lineHeight: 15, fontWeight: "500" },
    } as const) satisfies Record<string, TextStyle>;

/** The palette of the screen: the phone's look (or the person's choice), dressed in the company's color, for this platform. */
export function useTheme(): BrandedPalette {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const brand = useBrand((state) => state.colors);
  return brandPalette(scheme, brand, ANDROID ? "android" : "ios");
}
