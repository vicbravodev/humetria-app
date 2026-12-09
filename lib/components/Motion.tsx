import { useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useEffect } from "react";
import { Platform, type StyleProp, StyleSheet, type ViewStyle } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";

import { DURATION, EASE_OUT, enterRow } from "../motion";

/**
 * A tab's page each time it comes to the front: it rises a little and appears, instead of popping in. Tabs stay mounted, so
 * this is what moves when the person goes from Hoy to Semana and back. Hoy only fades: its band is pinned to the top.
 */
export function FocusFade({ children, style, rise = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; rise?: boolean }) {
  const reduced = useReducedMotion() || !rise;
  const shown = useSharedValue(1);
  useFocusEffect(
    useCallback(() => {
      shown.value = 0;
      shown.value = withTiming(1, { duration: DURATION.change, easing: EASE_OUT, reduceMotion: ReduceMotion.System });
    }, [shown]),
  );
  const animated = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: reduced ? 0 : (1 - shown.value) * 8 }] }));
  // On Android a fading page is drawn once to a texture, not redrawn per frame: smooth on a modest phone too.
  return (
    <Animated.View renderToHardwareTextureAndroid style={[styles.fill, style, animated]}>
      {children}
    </Animated.View>
  );
}

/** A row or a card of a list, entering after the ones before it. */
export function Enter({ index, children, style }: { index: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={enterRow(index)} style={style}>
      {children}
    </Animated.View>
  );
}

/**
 * What says «no»: on iPhone it shakes once, short, as the system's password does (300 ms). Android does not shake: the red
 * edge and words say it (canvas «Código o Face ID no reconocido»). Nothing moves with «reduce motion», or while `still`.
 */
export function Shake({ children, style, still = false }: { children: ReactNode; style?: StyleProp<ViewStyle>; still?: boolean }) {
  const offset = useSharedValue(0);
  useEffect(() => {
    if (still || Platform.OS === "android") return;
    const step = (to: number) => withTiming(to, { duration: 50, reduceMotion: ReduceMotion.System });
    offset.value = withSequence(step(-8), step(8), step(-6), step(6), step(0));
  }, [offset, still]);
  const animated = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** The shapes of a page that loads breathe softly, so the person sees it is coming and not stuck. */
export function Pulse({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const level = useSharedValue(1);
  useEffect(() => {
    level.value = withRepeat(withTiming(0.45, { duration: 800, easing: EASE_OUT, reduceMotion: ReduceMotion.System }), -1, true);
  }, [level]);
  const animated = useAnimatedStyle(() => ({ opacity: level.value }));
  return (
    <Animated.View renderToHardwareTextureAndroid style={[style, animated]}>
      {children}
    </Animated.View>
  );
}

/** A pressed control sinks a little and comes back: the touch is felt before anything else happens. */
export function usePressScale() {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return {
    style,
    onPressIn: () => {
      scale.value = withTiming(0.97, { duration: DURATION.tap, easing: EASE_OUT, reduceMotion: ReduceMotion.System });
    },
    onPressOut: () => {
      scale.value = withTiming(1, { duration: DURATION.tap, easing: EASE_OUT, reduceMotion: ReduceMotion.System });
    },
  };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
