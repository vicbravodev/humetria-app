import { type StyleProp, StyleSheet, Text, type TextStyle, View } from "react-native";
import Animated, { Keyframe, LayoutAnimationConfig, ReduceMotion } from "react-native-reanimated";

import { DURATION, EASE_OUT } from "../motion";

interface RollingClockProps {
  text: string;
  /** The figures' style: its `lineHeight` is the window each digit rolls through. */
  style: StyleProp<TextStyle>;
}

/** The new digit comes up from under its window in 250 ms, as the system's timer does; with «reduce motion» it just changes. */
function rollUp(height: number) {
  return new Keyframe({
    0: { opacity: 0, transform: [{ translateY: height * 0.6 }] },
    100: { opacity: 1, transform: [{ translateY: 0 }], easing: EASE_OUT },
  })
    .duration(DURATION.change)
    .reduceMotion(ReduceMotion.System);
}

/**
 * «3:12» that turns into «3:13»: only the digit that changed rolls (canvas «Cada minuto: las horas»). Each character keeps
 * its place by position and value, so a changed digit is a new one and enters; the rest stay still. Read as one number.
 */
export function RollingClock({ text, style }: RollingClockProps) {
  const height = StyleSheet.flatten(style)?.lineHeight ?? 0;
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={text} style={styles.row}>
      {/* The first time it shows, the number is simply there: only a later change rolls. */}
      <LayoutAnimationConfig skipEntering>
        {Array.from(text).map((character, index) => (
          <View key={`${String(index)}-${character}`} style={[styles.window, { height }]}>
            <Animated.View entering={rollUp(height)}>
              <Text testID="rolling-digit" style={style}>{character}</Text>
            </Animated.View>
          </View>
        ))}
      </LayoutAnimationConfig>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  window: { overflow: "hidden" },
});
