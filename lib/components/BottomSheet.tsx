import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { SlideInDown } from "react-native-reanimated";

import { SPRING } from "../motion";
import { radius, useTheme } from "../tokens";

interface BottomSheetProps {
  children: ReactNode;
  /** Read out as it changes (the steps of Marcar). */
  live?: boolean;
  /** A dimmed page behind, for a sheet the person must answer before going on. */
  scrim?: boolean;
}

/**
 * A sheet at the bottom, over the page: the floating sheet of iOS 26, 8 pt from the edges, or Material 3's, flush with the
 * bottom with its handle. It rises with the spatial spring.
 */
export function BottomSheet({ children, live = false, scrim = false }: BottomSheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const android = Platform.OS === "android";
  const shape = android
    ? { backgroundColor: theme.low, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingBottom: insets.bottom + 24, paddingHorizontal: 24 }
    : { backgroundColor: theme.card, borderRadius: radius.sheet, marginHorizontal: 8, marginBottom: Math.max(insets.bottom - 26, 8), paddingHorizontal: 22 };
  const sheet = (
    <Animated.View
      entering={SlideInDown.springify().stiffness(SPRING.spatial.stiffness).damping(SPRING.spatial.damping)}
      accessibilityLiveRegion={live ? "polite" : "none"}
      style={[styles.sheet, shape]}
    >
      <View style={[android ? styles.handle : styles.grabber, { backgroundColor: android ? theme.ink3 : theme.line }]} />
      {children}
    </Animated.View>
  );
  if (!scrim) return sheet;
  return (
    <View style={[StyleSheet.absoluteFill, styles.over]}>
      <View style={[StyleSheet.absoluteFill, styles.scrim]} />
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  over: { justifyContent: "flex-end" },
  scrim: { backgroundColor: "rgba(0,0,0,0.32)" },
  sheet: { paddingTop: 10, paddingBottom: 24, gap: 12 },
  grabber: { alignSelf: "center", width: 36, height: 5, borderRadius: 3 },
  handle: { alignSelf: "center", width: 32, height: 4, borderRadius: 2, marginTop: 2 },
});
