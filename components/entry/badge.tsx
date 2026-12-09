import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import Svg, { Defs, Path, Pattern, Rect } from "react-native-svg";

import { Icon, ICONS } from "../../lib/components/Icon";
import { SPRING } from "../../lib/motion";
import { fonts, useTheme } from "../../lib/tokens";
import type { HomeCompany } from "../../types/worker";
import { LogoChip } from "../home/logo-chip";
import { BrandSymbol } from "./brand";

const WIDTH = 240;
const HEAD = 84;

interface BadgeProps {
  /** Null: the badge in blank, before the app knows the company. */
  company: HomeCompany | null;
  firstName?: string;
  center?: string | null;
}

/** The slot for the lanyard, at the top of the head. */
function Slot() {
  const theme = useTheme();
  return <View style={[styles.slot, { backgroundColor: theme.page }]} />;
}

/**
 * The work badge of the entrance (canvas «el gafete en blanco»): in blank, striped and tilted, until the code says the company;
 * then it takes its band, its logo and the person's name, and straightens with a spring.
 */
export function Badge({ company, firstName, center = null }: BadgeProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const tilt = useSharedValue(-3);
  const filled = company !== null;

  useEffect(() => {
    const to = filled ? 0 : -3;
    tilt.value = reduced ? to : withSpring(to, SPRING.spatial);
  }, [filled, reduced, tilt]);

  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${String(tilt.value)}deg` }] }));

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={company === null ? "Gafete en blanco" : `Gafete de ${company.name}${firstName === undefined ? "" : `, ${firstName}`}`}
      style={[styles.badge, { backgroundColor: theme.card, borderColor: theme.line }, theme.dark ? null : styles.shadow, turn]}
    >
      {company === null ? (
        <View style={styles.head}>
          <Svg width={WIDTH} height={HEAD} style={StyleSheet.absoluteFill}>
            <Defs>
              <Pattern id="stripes" width={16} height={16} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <Rect width={8} height={16} fill={theme.fill} />
                <Path d="M8 0h8v16H8z" fill={theme.card} />
              </Pattern>
            </Defs>
            <Rect width={WIDTH} height={HEAD} fill="url(#stripes)" />
          </Svg>
          <Slot />
          <View style={styles.symbol}>
            <BrandSymbol size={34} />
          </View>
        </View>
      ) : (
        <Animated.View entering={FadeIn.duration(250)} style={[styles.head, { backgroundColor: theme.band }]}>
          <Slot />
          <LogoChip company={company} />
        </Animated.View>
      )}
      <View style={styles.foot}>
        {company === null ? (
          <>
            <View style={[styles.avatar, { backgroundColor: theme.fill }]}>
              <Icon name={ICONS.person} color={theme.ink3} size={28} />
            </View>
            <View style={[styles.bar, { width: 150, height: 12, marginTop: 12, backgroundColor: theme.fill }]} />
            <View style={[styles.bar, { width: 100, height: 10, marginTop: 8, backgroundColor: theme.fill }]} />
          </>
        ) : (
          <>
            <View style={[styles.avatar, { backgroundColor: theme.soft }]}>
              <Text style={[styles.initial, { color: theme.onSoft }]}>{(firstName ?? company.name).slice(0, 1).toUpperCase()}</Text>
            </View>
            {firstName === undefined ? null : <Text style={[styles.name, { color: theme.ink }]}>{firstName}</Text>}
            {center === null ? null : <Text style={[styles.center, { color: theme.ink2 }]}>{center}</Text>}
          </>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: { width: WIDTH, borderRadius: 22, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth },
  shadow: { shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: 20 }, elevation: 8 },
  head: { height: HEAD, alignItems: "center", justifyContent: "center" },
  slot: { position: "absolute", top: 10, left: WIDTH / 2 - 20, width: 40, height: 7, borderRadius: 4 },
  symbol: { opacity: 0.45 },
  foot: { alignItems: "center", marginTop: -30, paddingHorizontal: 16, paddingBottom: 20 },
  avatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 4, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  initial: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 26 },
  bar: { borderRadius: 6 },
  name: { marginTop: 6, fontSize: 19, lineHeight: 24, fontWeight: "600", textAlign: "center" },
  center: { fontSize: 14, lineHeight: 19, textAlign: "center" },
});
