import { StyleSheet, Text } from "react-native";

import { fonts, useTheme } from "../tokens";

export type BadgeTone = "warning" | "success" | "danger" | "muted";

interface BadgeProps {
  label: string;
  tone: BadgeTone;
}

/** A short state, colored by what it means: never color alone, the word says it too. */
export function Badge({ label, tone }: BadgeProps) {
  const theme = useTheme();
  const colors = {
    warning: [theme.warning, theme.warningForeground],
    success: [theme.accent, theme.primary],
    danger: [theme.dangerBackground, theme.danger],
    muted: [theme.separator, theme.mutedForeground],
  } as const satisfies Record<BadgeTone, readonly [string, string]>;
  const [background, foreground] = colors[tone];

  return <Text style={[styles.badge, { backgroundColor: background, color: foreground }]}>{label}</Text>;
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: "hidden", fontSize: 13, fontFamily: fonts.semibold },
});
