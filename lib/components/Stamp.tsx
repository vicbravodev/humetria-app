import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, type LayoutAnimation, useReducedMotion, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, G, Path, Text as SvgText, TextPath } from "react-native-svg";

import { DURATION, EASE_OUT, REDUCED_FADE, SPRING } from "../motion";
import { fonts } from "../tokens";

/** The canvas's stamp, measured from its size: the rings, the radius of each line of text and the time in the middle. */
export function stampGeometry(size: number) {
  const center = size / 2;
  const outer = center - 4;
  const inner = center - 30;
  return {
    center,
    outer,
    inner,
    top: inner + 7,
    bottom: outer - 9,
    label: Math.max(11, Math.round(size * 0.056)),
    time: Math.round(size * 0.235),
    baseline: center + Math.round(size * 0.08),
  };
}

/** The length of a half ring of this radius: where its middle is, along the path. */
function arcLength(radius: number): number {
  return Math.PI * radius;
}

interface StampProps {
  time: string;
  /** Around the top: the kind of mark («SALIDA A COMER», «REGRESO · SEÑALADO», «ACUERDO · FIRMADO»). */
  top: string;
  /** Around the bottom: the company and the date. */
  bottom: string;
  ink: string;
  size?: number;
  /** A mark RH will see flagged: dashed ring, no bounce. */
  flagged?: boolean;
  /** It falls on the paper as it appears; off where it is only shown again (Mis firmas). */
  animated?: boolean;
  /** What the screen reader says, in words: the rings read in capitals. */
  label?: string;
}

/*
 * The stamp's −3° lives in the drawing (the SVG group and the time), not on the view: a turned view left a turned square of
 * another green behind the stamp on Android. The view turns only while it falls, from −9° (−12° in all) back to 0.
 */
const TILT = -3;

/** It falls on the paper: from 1.25 and −12° to its −3°, with the festive spring (iOS bouncy; Android's expressive one). */
function fall(): LayoutAnimation {
  "worklet";
  return {
    initialValues: { opacity: 0, transform: [{ scale: 1.25 }, { rotate: "-9deg" }] },
    animations: {
      opacity: withTiming(1, { duration: DURATION.tap }),
      transform: [{ scale: withSpring(1, SPRING.festive) }, { rotate: withSpring("0deg", SPRING.festive) }],
    },
  };
}

/** A flagged mark settles from 1.04 without bounce. */
function settle(): LayoutAnimation {
  "worklet";
  return {
    initialValues: { opacity: 0, transform: [{ scale: 1.04 }] },
    animations: {
      opacity: withTiming(1, { duration: DURATION.change, easing: EASE_OUT }),
      transform: [{ scale: withTiming(1, { duration: DURATION.change, easing: EASE_OUT }) }],
    },
  };
}

/**
 * The stamp: what was recorded, with its time, kind, company and date. The one festive moment of the app: it falls from 1.25
 * turning from −12° to −3° with the festive spring. A flagged one settles from 1.04 without bounce; with «reduce motion» it
 * only fades in 150 ms.
 */
export function Stamp({ time, top, bottom, ink, size = 236, flagged = false, animated = true, label }: StampProps) {
  const g = stampGeometry(size);
  const reduced = useReducedMotion();
  const entering = !animated ? undefined : reduced ? FadeIn.duration(REDUCED_FADE) : flagged ? settle : fall;
  const arcTop = `M ${String(g.center - g.top)},${String(g.center)} A ${String(g.top)},${String(g.top)} 0 0,1 ${String(g.center + g.top)},${String(g.center)}`;
  const arcBottom = `M ${String(g.center - g.bottom)},${String(g.center)} A ${String(g.bottom)},${String(g.bottom)} 0 0,0 ${String(g.center + g.bottom)},${String(g.center)}`;
  const middle = (g.outer + g.inner) / 2;

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label ?? `${top}, ${bottom}, ${time}`}
      {...(entering === undefined ? {} : { entering })}
      style={[{ width: size, height: size }, styles.box]}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${String(size)} ${String(size)}`}>
        <Defs>
          <Path id="stamp-top" d={arcTop} />
          <Path id="stamp-bottom" d={arcBottom} />
        </Defs>
        <G transform={`rotate(${String(TILT)} ${String(g.center)} ${String(g.center)})`}>
        <Circle testID="stamp-ring" cx={g.center} cy={g.center} r={g.outer} fill="none" stroke={ink} strokeWidth={3} {...(flagged ? { strokeDasharray: [7, 6] } : {})} />
        <Circle cx={g.center} cy={g.center} r={g.inner} fill="none" stroke={ink} strokeWidth={1.5} />
        <Circle cx={g.center - middle} cy={g.center} r={2.4} fill={ink} />
        <Circle cx={g.center + middle} cy={g.center} r={2.4} fill={ink} />
        {/* The anchor goes on the text, not on its path: iOS ignores it there and started each line at the top of the ring,
            turned 60° and cut at its end. Measured from the path's middle, it sits centered on both systems. */}
        <SvgText fill={ink} fontFamily={fonts.bold} fontSize={g.label} letterSpacing={1} textAnchor="middle">
          <TextPath href="#stamp-top" startOffset={arcLength(g.top) / 2}>{top}</TextPath>
        </SvgText>
        <SvgText fill={ink} fontFamily={fonts.semibold} fontSize={g.label} letterSpacing={1} textAnchor="middle">
          <TextPath href="#stamp-bottom" startOffset={arcLength(g.bottom) / 2}>{bottom}</TextPath>
        </SvgText>
        </G>
      </Svg>
      {/* The time, in Humetría's letter: centered on the stamp, a little under its middle as the canvas draws it. */}
      <View testID="stamp-time" style={[StyleSheet.absoluteFill, styles.middle, styles.tilt, { paddingTop: (g.baseline - g.center) * 2 - g.time * 0.3 }]}>
        <Text style={[styles.time, { color: ink, fontSize: g.time, lineHeight: g.time * 1.1 }]}>{time}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: "center" },
  tilt: { transform: [{ rotate: `${String(TILT)}deg` }] },
  middle: { alignItems: "center", justifyContent: "center" },
  time: { fontFamily: fonts.extrabold, letterSpacing: -1.5, fontVariant: ["tabular-nums"] },
});
