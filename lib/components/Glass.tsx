import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import type { ReactNode } from "react";
import { Platform, StyleSheet, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "../tokens";

interface GlassProps {
  style?: StyleProp<ViewStyle>;
  /** Over the camera: dark glass, whatever the phone's appearance. */
  dark?: boolean;
  children: ReactNode;
}

/** Liquid Glass on iOS 26; before it, and on Android, the card's color with a hairline, as the system's own controls. */
export function Glass({ style, dark = false, children }: GlassProps) {
  const theme = useTheme();
  const glass = Platform.OS === "ios" && isLiquidGlassAvailable();

  return (
    <GlassView
      isInteractive
      glassEffectStyle={glass ? "regular" : "none"}
      colorScheme={dark ? "dark" : "auto"}
      style={[style, glass ? null : [styles.fallback, dark ? styles.darkFallback : { backgroundColor: theme.card, borderColor: theme.border }]]}
    >
      {children}
    </GlassView>
  );
}

const styles = StyleSheet.create({
  fallback: { borderWidth: StyleSheet.hairlineWidth },
  darkFallback: { backgroundColor: "rgba(34,48,45,0.72)", borderColor: "rgba(255,255,255,0.14)" },
});
