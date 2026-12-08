import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import type { ReactNode } from "react";
import { Platform, StyleSheet, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "../tokens";

interface GlassProps {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** Liquid Glass on iOS 26; before it, and on Android, the card's color with a hairline, as the system's own controls. */
export function Glass({ style, children }: GlassProps) {
  const theme = useTheme();
  const glass = Platform.OS === "ios" && isLiquidGlassAvailable();

  return (
    <GlassView
      isInteractive
      glassEffectStyle={glass ? "regular" : "none"}
      style={[style, glass ? null : [styles.fallback, { backgroundColor: theme.card, borderColor: theme.border }]]}
    >
      {children}
    </GlassView>
  );
}

const styles = StyleSheet.create({
  fallback: { borderWidth: StyleSheet.hairlineWidth },
});
