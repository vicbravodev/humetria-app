import { type ReactNode, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { ReduceMotion, useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import type { ArcFill } from "../../lib/arc";
import { DURATION, EASE_OUT } from "../../lib/motion";

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The h of Humetría's symbol, as the canvas draws it: the stem, and the arch the hours run along, foot to foot. */
const STEM = "M12 6V36";
const ARCH = "M12 58V36C12 17 52 17 52 36V58";

function bezierLength(): number {
  // The arch's curve, (12,36) (12,17) (52,17) (52,36), measured in small steps.
  const point = (t: number): [number, number] => {
    const u = 1 - t;
    return [u ** 3 * 12 + 3 * u * u * t * 12 + 3 * u * t * t * 52 + t ** 3 * 52, u ** 3 * 36 + 3 * u * u * t * 17 + 3 * u * t * t * 17 + t ** 3 * 36];
  };
  let length = 0;
  let [x, y] = point(0);
  for (let step = 1; step <= 200; step += 1) {
    const [nx, ny] = point(step / 200);
    length += Math.hypot(nx - x, ny - y);
    [x, y] = [nx, ny];
  }
  return length;
}

const ARCH_LENGTH = 22 + bezierLength() + 22;
const WIDTH = 7;

interface HoursArcProps {
  fill: ArcFill;
  label: string;
  /** The color of the text and of the hours, on the band. */
  color: string;
  /** The hours inside the arch, or the step to see them. */
  children: ReactNode;
}

/** The hours run along the arch from where they were to where they are: from the foot when Hoy opens, a stretch after a mark. */
function WorkedPath({ worked, color }: { worked: number; color: string }) {
  const drawn = useSharedValue(0);
  useEffect(() => {
    drawn.value = withTiming(worked, { duration: DURATION.fill, easing: EASE_OUT, reduceMotion: ReduceMotion.System });
  }, [drawn, worked]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: ARCH_LENGTH - drawn.value }));
  return (
    <AnimatedPath
      testID="arc-worked"
      d={ARCH}
      fill="none"
      stroke={color}
      strokeWidth={WIDTH}
      strokeLinecap="round"
      strokeDasharray={[ARCH_LENGTH, ARCH_LENGTH * 2]}
      animatedProps={props}
    />
  );
}

/** The hours fill the h of the symbol toward the agreed day; at lunch, the time away shows after them, paler. */
export function HoursArc({ fill, label, color, children }: HoursArcProps) {
  const worked = fill.worked * ARCH_LENGTH;
  const track = `${color}3D`;
  const pause = fill.pause;

  return (
    <View style={styles.box}>
      <Svg accessibilityRole="image" accessibilityLabel={label} width={212} height={201} viewBox="0 2 64 61">
        <Path d={STEM} fill="none" stroke={track} strokeWidth={WIDTH} strokeLinecap="round" />
        <Path d={ARCH} fill="none" stroke={track} strokeWidth={WIDTH} strokeLinecap="round" />
        {pause !== null && pause.to > pause.from ? (
          <Path
            testID="arc-pause"
            d={ARCH}
            fill="none"
            stroke={`${color}8C`}
            strokeWidth={WIDTH}
            strokeLinecap="round"
            strokeDasharray={[0, pause.from * ARCH_LENGTH, (pause.to - pause.from) * ARCH_LENGTH, ARCH_LENGTH * 2]}
          />
        ) : null}
        {worked > 0 ? <WorkedPath worked={worked} color={color} /> : null}
      </Svg>
      <View style={styles.inside}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: 212, height: 201, alignSelf: "center" },
  inside: { position: "absolute", left: 0, right: 0, top: 96, alignItems: "center" },
});
