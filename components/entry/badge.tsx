import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import Svg, { Path, Rect } from "react-native-svg";

import { Icon, ICONS } from "../../lib/components/Icon";
import { successFeel } from "../../lib/feel";
import { DURATION, growFromLeft, SPRING } from "../../lib/motion";
import { fonts, useTheme } from "../../lib/tokens";
import type { HomeCompany } from "../../types/worker";
import { LogoChip } from "../home/logo-chip";
import { BrandSymbol } from "./brand";

const WIDTH = 240;
const HEAD = 96;
/** The width of one stripe and its gap, on the blank badge. */
const STRIPE = 16;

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
 * then, in front of the person, the company's band enters from the left in 600 ms with its logo and the name, the badge
 * straightens with a spring (iPhone smooth; Android 380 / 0.8) and the hand feels it (canvas «El gafete toma la marca»).
 * With «reduce motion» the blank badge fades to the full one in 250 ms.
 */
export function Badge({ company: given, firstName, center = null }: BadgeProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const tilt = useSharedValue(-3);
  // It opens blank and takes the mark a frame later, so the person sees it happen.
  const [shown, setShown] = useState<HomeCompany | null>(null);
  const company = shown;
  const filled = company !== null;

  useEffect(() => {
    if (given === null) {
      setShown(null);
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      setShown(given);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [given]);

  useEffect(() => {
    if (filled) successFeel();
  }, [filled]);

  useEffect(() => {
    const to = filled ? 0 : -3;
    tilt.value = reduced ? to : withSpring(to, SPRING.spatial);
  }, [filled, reduced, tilt]);

  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${String(tilt.value)}deg` }] }));

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={given === null ? "Gafete en blanco" : `Gafete de ${given.name}${firstName === undefined ? "" : `, ${firstName}`}`}
      style={[styles.badge, { backgroundColor: theme.card, borderColor: theme.line }, theme.dark ? null : styles.shadow, turn]}
    >
      {company === null ? (
        <View style={[styles.head, styles.blankHead]}>
          {/* Diagonal stripes drawn as lines: a rotated SVG pattern came out as dots on iPhone. */}
          <Svg width={WIDTH} height={HEAD} style={StyleSheet.absoluteFill}>
            <Rect width={WIDTH} height={HEAD} fill={theme.card} />
            {Array.from({ length: Math.ceil((WIDTH + HEAD) / STRIPE) }, (_, index) => {
              const x = index * STRIPE - HEAD;
              return <Path key={String(index)} d={`M${String(x)} ${String(HEAD)}L${String(x + HEAD)} 0`} stroke={theme.fill} strokeWidth={STRIPE / 2} />;
            })}
          </Svg>
          <Slot />
          <View style={styles.symbol}>
            <BrandSymbol size={30} />
          </View>
        </View>
      ) : (
        <Animated.View {...(reduced ? { entering: FadeIn.duration(DURATION.change) } : {})} style={styles.head}>
          <Animated.View {...(reduced ? {} : { entering: growFromLeft(0) })} style={[StyleSheet.absoluteFill, styles.fromLeft, { backgroundColor: theme.band }]} />
          <Slot />
          <Animated.View {...(reduced ? {} : { entering: FadeIn.duration(DURATION.change).delay(DURATION.change) })}>
            <LogoChip company={company} />
          </Animated.View>
        </Animated.View>
      )}
      <View style={styles.foot}>
        {company === null ? (
          <>
            <View style={[styles.avatar, { backgroundColor: theme.fill }]}>
              <Icon name={ICONS.silhouette} color={theme.ink3} size={28} />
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
  blankHead: { justifyContent: "flex-start", paddingTop: 22 },
  symbol: { opacity: 0.45 },
  fromLeft: { transformOrigin: "left" },
  foot: { alignItems: "center", marginTop: -30, paddingHorizontal: 16, paddingBottom: 20 },
  avatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 4, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  initial: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 26 },
  bar: { borderRadius: 6 },
  name: { marginTop: 6, fontSize: 19, lineHeight: 24, fontWeight: "600", textAlign: "center" },
  center: { fontSize: 14, lineHeight: 19, textAlign: "center" },
});
