import { type ReactNode, useEffect } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from "react-native-reanimated";

import { EASE_OUT, enterRow, SPRING } from "../motion";

/** A row or a card of a list, entering after the ones before it. */
export function Enter({ index, children, style }: { index: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={enterRow(index)} style={style}>
      {children}
    </Animated.View>
  );
}

/**
 * What says «no»: it shakes once, short, as the system's password does (300 ms), on iPhone and Android alike (canvas «Código
 * o Face ID no reconocido»). Nothing moves with «reduce motion», or while `still`: the red edge and words say it.
 */
export function Shake({ children, style, still = false }: { children: ReactNode; style?: StyleProp<ViewStyle>; still?: boolean }) {
  const offset = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    const step = (to: number) => withTiming(to, { duration: 50, reduceMotion: ReduceMotion.System });
    offset.value = withSequence(step(-8), step(8), step(-6), step(6), step(-3), step(0));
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

/**
 * A pressed control sinks to 0.97 and comes back with the quick tap spring (iPhone 0.3 s · 0.86; Android Material's fast
 * effects spring): the touch is felt before anything else happens. With «reduce motion» it does not scale at all.
 */
export function usePressScale() {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return {
    style,
    onPressIn: () => {
      if (reduced) return;
      scale.value = withSpring(0.97, SPRING.tap);
    },
    onPressOut: () => {
      if (reduced) return;
      scale.value = withSpring(1, SPRING.tap);
    },
  };
}
