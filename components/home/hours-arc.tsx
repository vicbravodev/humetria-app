import { useEffect } from "react";
import { StyleSheet } from "react-native";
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

export const ARCH_LENGTH = 22 + bezierLength() + 22;
export const ARC_WIDTH = 7;
const WIDTH = ARC_WIDTH;

/**
 * How long the worked stroke is drawn for a share of the day: its round tip adds half the width past the end, so the stroke
 * stops that much short and the eye reads half as half (round 5 measured ~3.5 points over). A whole day is the whole arch,
 * its tip on the track's; before any hour, nothing; the first minutes, a dot.
 */
export function drawnLength(share: number): number {
  if (share >= 1) return ARCH_LENGTH;
  if (share <= 0) return 0;
  const end = share * ARCH_LENGTH;
  // In the last width of the arch the discount fades out, so the stroke closes on the track's tip smoothly (round 6).
  const left = ARCH_LENGTH - end;
  const tip = left >= WIDTH ? WIDTH / 2 : (WIDTH / 2) * (left / WIDTH);
  // The first minutes still show: a dot, the tip alone.
  return Math.max(0.01, end - tip);
}

/** The lunch's stretch after the hours, `from` to `to` (shares): its round tip counted in, as the worked stroke's. */
export function pauseLength(from: number, to: number): number {
  return Math.max(0.01, (to - from) * ARCH_LENGTH - WIDTH / 2);
}

interface HoursArcProps {
  fill: ArcFill;
  label: string;
  /** The color of the hours on the band. */
  color: string;
  /** The part still to fill. */
  track: string;
  /** Its width; the height follows the symbol's proportion. */
  size?: number;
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
export function HoursArc({ fill, label, color, track, size = 132 }: HoursArcProps) {
  const worked = drawnLength(fill.worked);
  const pause = fill.pause;

  return (
    <Svg accessibilityRole="image" accessibilityLabel={label} width={size} height={Math.round((size * 61) / 64)} viewBox="0 2 64 61" style={styles.svg}>
      <Path d={STEM} fill="none" stroke={track} strokeWidth={WIDTH} strokeLinecap="round" />
      <Path d={ARCH} fill="none" stroke={track} strokeWidth={WIDTH} strokeLinecap="round" />
      {pause !== null && pause.to > pause.from ? (
        <Path
          testID="arc-pause"
          d={ARCH}
          fill="none"
          stroke={color}
          strokeOpacity={0.45}
          strokeWidth={WIDTH}
          strokeLinecap="round"
          strokeDasharray={[0, pause.from * ARCH_LENGTH, pauseLength(pause.from, pause.to), ARCH_LENGTH * 2]}
        />
      ) : null}
      {worked > 0 ? <WorkedPath worked={worked} color={color} /> : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  svg: { overflow: "visible", flexShrink: 0 },
});
