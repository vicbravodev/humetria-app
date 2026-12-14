/*
 * The roles of the v3 design system (canvas «v3 sistema de diseño», «Color: roles que salen del color de la empresa»).
 * The shape and the neutrals are Humetría's; the action, the band and the soft tone are the company's. iPhone keeps the
 * system's grays; Android tints its neutrals with the company's hue, as Material 3 does.
 */
export interface Palette {
  /** The page behind the groups and cards. */
  page: string;
  card: string;
  /** Android's lowest container: sheets. On iPhone, the card. */
  low: string;
  /** The filled cell of the card (a mark done), a tonal button on iPhone, the track of a bar. */
  fill: string;
  ink: string;
  ink2: string;
  ink3: string;
  line: string;
  /** The edge of a field: 3:1 on the field and on every surface around it (WCAG 1.4.11), unlike `line`. */
  outline: string;
  /** The color of the action: filled button, switch, link. Measured at 4.5:1 on the page. */
  acc: string;
  onAcc: string;
  /** The soft tone of the company: the next cell, the active tab, the initials. */
  soft: string;
  onSoft: string;
  /** The one amber of the app: what is flagged and what is missing. */
  warnBg: string;
  warn: string;
  warnLine: string;
  ok: string;
  okBg: string;
  danger: string;
  dangerBg: string;
  /** iPhone's glass controls (the «…» beside the main button). */
  glass: string;
  glassEdge: string;
  /** Android's navigation bar. */
  nav: string;

  // The names the screens grew up with, kept as the same roles.
  primary: string;
  primaryForeground: string;
  background: string;
  foreground: string;
  mutedForeground: string;
  border: string;
  separator: string;
  accent: string;
  warning: string;
  warningForeground: string;
  dangerBackground: string;
  surface: string;
  container: string;
  containerHigh: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
}

/** The fixed part of a look: the neutrals of iPhone, and the signals (amber, green, red) of each platform. */
export interface Neutrals {
  page: string;
  card: string;
  low: string;
  fill: string;
  ink: string;
  ink2: string;
  ink3: string;
  line: string;
  outline: string;
  warnBg: string;
  warn: string;
  warnLine: string;
  ok: string;
  okBg: string;
  danger: string;
  dangerBg: string;
  glass: string;
  glassEdge: string;
  nav: string;
}

/** iPhone: the system's grouped grays. */
export const IOS = {
  light: {
    page: "#F2F2F7", card: "#FFFFFF", low: "#FFFFFF", fill: "#E9E9EE", ink: "#000000", ink2: "#5F5F66", ink3: "#86868B", line: "#E1E1E6", outline: "#7A7A80",
    warnBg: "#FFF1CC", warn: "#6B4A00", warnLine: "#C98A00", ok: "#1E7F4F", okBg: "#E3F4EA", danger: "#D70015", dangerBg: "#FDE7E9",
    glass: "rgba(250, 250, 252, 0.8)", glassEdge: "rgba(0, 0, 0, 0.1)", nav: "#FFFFFF",
  },
  dark: {
    page: "#000000", card: "#1C1C1E", low: "#1C1C1E", fill: "#2C2C2E", ink: "#FFFFFF", ink2: "#AEAEB2", ink3: "#8D8D93", line: "#38383A", outline: "#8D8D93",
    warnBg: "#3A2E12", warn: "#F2CF85", warnLine: "#E0A93B", ok: "#4CD98A", okBg: "#123322", danger: "#FF6961", dangerBg: "#3A1A1A",
    glass: "rgba(40, 40, 44, 0.78)", glassEdge: "rgba(255, 255, 255, 0.14)", nav: "#1C1C1E",
  },
} as const satisfies Record<"light" | "dark", Neutrals>;

/** Android's signals; its neutrals come from the company's hue (`lib/brand.ts`). */
export const ANDROID_SIGNALS = {
  light: { warnBg: "#FFE9A8", warn: "#3D2E00", warnLine: "#B07A00", ok: "#1E7F4F", okBg: "#DDF3E5", danger: "#BA1A1A", dangerBg: "#FFDAD6" },
  dark: { warnBg: "#4A3A00", warn: "#FFDF92", warnLine: "#E0B84A", ok: "#7BD9A4", okBg: "#173324", danger: "#FFB4AB", dangerBg: "#93000A" },
} as const;

/** Humetría's jade, the color of a company that set none. */
export const HUMETRIA = { color: "#0B7A6F", onColor: "#FFFFFF", soft: "#E5F1EE", darkPrimary: "#3CCFBD", darkOnPrimary: "#0F1716", darkSoft: "#213330" } as const;
