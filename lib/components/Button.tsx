import { readableOn } from "../contrast";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import Animated from "react-native-reanimated";

import { tapFeel } from "../feel";

import { MIN_TOUCH_TARGET, useTheme } from "../tokens";
import { Glass } from "./Glass";
import { Icon, type IconName } from "./Icon";
import { usePressScale } from "./Motion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type ButtonKind = "prominent" | "secondary" | "plain";

interface ButtonProps {
  title: string;
  onPress: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  danger?: boolean;
  /** A symbol before the words, for a step that is a thing to do with the phone (scan). */
  icon?: IconName;
  /** The button inside a card (Pendientes): as the system's small one, still a full touch target. */
  small?: boolean;
  /** What a screen reader says when the words alone do not say which (one card among several). */
  accessibilityLabel?: string;
  /** iOS: the secondary step over a camera or a photo is glass; on the page it is the gray fill with the accent's words. */
  glass?: boolean;
}

/**
 * The platform's buttons: a full capsule for the main step (iOS prominent, Material filled), a tinted one beside it
 * (glass / tonal) and plain text for the small step.
 */
export function Button({ title, onPress, kind = "prominent", disabled = false, danger = false, icon, small = false, accessibilityLabel, glass = false }: ButtonProps) {
  const theme = useTheme();
  const android = Platform.OS === "android";
  const background = { prominent: theme.primary, secondary: android ? theme.secondaryContainer : theme.fill, plain: "transparent" }[kind];
  const foreground = danger ? theme.danger : { prominent: theme.primaryForeground, secondary: android ? theme.onSecondaryContainer : glass ? theme.ink : readableOn(theme.acc, theme.fill), plain: theme.primary }[kind];
  const regular = kind === "prominent" ? (android ? 60 : 56) : kind === "secondary" ? 52 : MIN_TOUCH_TARGET;
  const height = small ? (android ? 40 : MIN_TOUCH_TARGET) : regular;
  const press = usePressScale();
  // The main step sinks and taps the hand; the small text steps only dim, as the system's.
  const feel = {
    onPressIn: () => {
      press.onPressIn();
      if (kind === "prominent") tapFeel();
    },
    onPressOut: press.onPressOut,
  };

  const content = (
    <>
      {icon === undefined ? null : <Icon name={icon} color={foreground} size={20} />}
      <Text style={[styles.text, small && styles.smallText, { color: foreground, fontWeight: kind === "plain" ? "500" : "600" }]}>{title}</Text>
    </>
  );

  if (kind === "plain") {
    return (
      <Pressable
        accessibilityRole="button"
        {...(accessibilityLabel === undefined ? {} : { accessibilityLabel })}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        android_ripple={{ color: theme.separator, borderless: false }}
        style={({ pressed }) => [styles.button, { minHeight: height }, (pressed || disabled) && styles.dim]}
      >
        {content}
      </Pressable>
    );
  }

  // Over a camera the step beside the main one is glass, as the system's own (canvas: gray fill on the page).
  if (kind === "secondary" && !android && glass) {
    return (
      <AnimatedPressable accessibilityRole="button" {...(accessibilityLabel === undefined ? {} : { accessibilityLabel })} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} {...feel} style={[disabled ? styles.dim : null, press.style]}>
        <Glass style={[styles.button, { minHeight: height }]}>{content}</Glass>
      </AnimatedPressable>
    );
  }

  return (
    <AnimatedPressable
      accessibilityRole="button"
        {...(accessibilityLabel === undefined ? {} : { accessibilityLabel })}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      {...feel}
      android_ripple={{ color: theme.separator, borderless: false }}
      style={[styles.button, { minHeight: height, backgroundColor: background }, disabled && styles.dim, press.style]}
    >
      {content}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 999, overflow: "hidden", flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  dim: { opacity: 0.6 },
  text: { fontSize: 17 },
  smallText: { fontSize: 15 },
});
