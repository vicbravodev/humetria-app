import { type ReactNode, useRef } from "react";
import { PanResponder, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, ReduceMotion, SlideInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";

import { DURATION, REDUCED_FADE, SPRING } from "../motion";
import { radius, useTheme } from "../tokens";

interface BottomSheetProps {
  children: ReactNode;
  /** Read out as it changes (the steps of Marcar). */
  live?: boolean;
  /** A dimmed page behind, for a sheet the person must answer before going on. */
  scrim?: boolean;
  /** The sheet can be lowered: dragged down from its handle, or the handle tapped (VoiceOver and TalkBack too). */
  onDismiss?: () => void;
}

/** Past this far down, or this fast, a dragged sheet goes; short of it, it springs back. */
const DISMISS_DISTANCE = 80;
const DISMISS_SPEED = 0.5;

/**
 * A sheet at the bottom, over the page: the floating sheet of iOS 26, 8 pt from the edges, or Material 3's, flush with the
 * bottom with its handle (canvas «Hojas»). It rises with the spatial spring (iPhone smooth 0.45 s; Android Expressive
 * 380 / 0.8) while the page behind dims in 250 ms; with «reduce motion» it only fades in 150 ms. One that can be lowered
 * follows the finger down from its handle.
 */
export function BottomSheet({ children, live = false, scrim = false, onDismiss }: BottomSheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const android = Platform.OS === "android";
  const drag = useSharedValue(0);
  const dragged = useAnimatedStyle(() => ({ transform: [{ translateY: drag.value }] }));
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) => dismiss.current !== undefined && gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderMove: (_event, gesture) => {
        drag.value = Math.max(gesture.dy, 0);
      },
      onPanResponderRelease: (_event, gesture) => {
        if (gesture.dy > DISMISS_DISTANCE || gesture.vy > DISMISS_SPEED) dismiss.current?.();
        else drag.value = withSpring(0, SPRING.spatial);
      },
      onPanResponderTerminate: () => {
        drag.value = withSpring(0, SPRING.spatial);
      },
    }),
  ).current;

  const shape = android
    ? { backgroundColor: theme.low, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingBottom: insets.bottom + 24, paddingHorizontal: 24 }
    : { backgroundColor: theme.card, borderRadius: radius.sheet, marginHorizontal: 8, marginBottom: Math.max(insets.bottom - 26, 8), paddingHorizontal: 22 };
  const entering = reduced
    ? FadeIn.duration(REDUCED_FADE)
    : SlideInDown.springify().stiffness(SPRING.spatial.stiffness).damping(SPRING.spatial.damping).reduceMotion(ReduceMotion.System);
  const handle = <View style={[android ? styles.handle : styles.grabber, { backgroundColor: android ? theme.ink3 : theme.line }]} />;
  const sheet = (
    <Animated.View entering={entering} accessibilityLiveRegion={live ? "polite" : "none"} style={[styles.sheet, shape, dragged]}>
      {onDismiss === undefined ? (
        handle
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Bajar la hoja" onPress={onDismiss} hitSlop={12} style={styles.handleArea} {...pan.panHandlers}>
          {handle}
        </Pressable>
      )}
      {children}
    </Animated.View>
  );
  if (!scrim) return sheet;
  return (
    <View style={[StyleSheet.absoluteFill, styles.over]} onAccessibilityEscape={onDismiss}>
      <Animated.View entering={FadeIn.duration(reduced ? REDUCED_FADE : DURATION.change)} style={[StyleSheet.absoluteFill, styles.scrim]} />
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  over: { justifyContent: "flex-end" },
  scrim: { backgroundColor: "rgba(0,0,0,0.32)" },
  sheet: { paddingTop: 10, paddingBottom: 24, gap: 12 },
  handleArea: { alignSelf: "stretch", alignItems: "center", paddingVertical: 4 },
  grabber: { alignSelf: "center", width: 36, height: 5, borderRadius: 3 },
  handle: { alignSelf: "center", width: 32, height: 4, borderRadius: 2, marginTop: 2 },
});
