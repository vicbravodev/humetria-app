import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useTheme } from "../../lib/tokens";

/** The Humetría symbol's arch, as the canvas draws it: 16 of straight sides and a half circle of radius 22 on top. */
const ARCH = "M10 49V33A22 22 0 0 1 54 33V49";
const ARCH_LENGTH = 16 * 2 + Math.PI * 22;

interface HoursArcProps {
  /** How much of the agreed day is done, from 0 to 1. */
  share: number;
  label: string;
  /** What sits inside the arch, at its foot: the hours, or the step to see them. */
  children: ReactNode;
}

/** The hours fill the symbol's arch toward the agreed day. */
export function HoursArc({ share, label, children }: HoursArcProps) {
  const theme = useTheme();
  const filled = Math.min(1, Math.max(0, share)) * ARCH_LENGTH;

  return (
    <View style={styles.box}>
      <Svg accessibilityRole="image" accessibilityLabel={label} width={260} height={187} viewBox="0 5 64 46">
        <Path d={ARCH} fill="none" stroke={theme.separator} strokeWidth={5.22} strokeLinecap="round" />
        {filled > 0 ? (
          <Path d={ARCH} fill="none" stroke={theme.primary} strokeWidth={5.22} strokeLinecap="round" strokeDasharray={[filled, ARCH_LENGTH]} />
        ) : null}
      </Svg>
      <View style={styles.inside}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: 260, height: 187, alignSelf: "center" },
  inside: { position: "absolute", left: 0, right: 0, bottom: 6, alignItems: "center" },
});
