import Svg, { Path } from "react-native-svg";

import { useTheme } from "../../lib/tokens";

/** The Humetría symbol's arch, drawn once, measured once: 40 of straight sides and the curve on top. */
const ARCH = "M12 56V36C12 17 52 17 52 36V56";
const ARCH_LENGTH = 94.69;

interface HoursArcProps {
  /** How much of the agreed day is done, from 0 to 1. */
  share: number;
  label: string;
}

/** The hours fill the symbol's arch toward the agreed day. */
export function HoursArc({ share, label }: HoursArcProps) {
  const theme = useTheme();
  const filled = Math.min(1, Math.max(0, share)) * ARCH_LENGTH;

  return (
    <Svg accessibilityRole="image" accessibilityLabel={label} width={46} height={42} viewBox="5 15 54 46">
      <Path d={ARCH} fill="none" stroke={theme.separator} strokeWidth={8} strokeLinecap="round" />
      {filled > 0 ? (
        <Path d={ARCH} fill="none" stroke={theme.primary} strokeWidth={8} strokeLinecap="round" strokeDasharray={[filled, ARCH_LENGTH]} />
      ) : null}
    </Svg>
  );
}
