import { Platform, Pressable, StyleSheet, Text } from "react-native";
import Animated from "react-native-reanimated";

import { tapFeel } from "../feel";

import { fonts, MIN_TOUCH_TARGET, useTheme } from "../tokens";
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
}

/**
 * The platform's buttons: a full capsule for the main step (iOS prominent, Material filled), a tinted one beside it
 * (glass / tonal) and plain text for the small step.
 */
export function Button({ title, onPress, kind = "prominent", disabled = false, danger = false, icon }: ButtonProps) {
  const theme = useTheme();
  const android = Platform.OS === "android";
  const background = { prominent: theme.primary, secondary: android ? theme.secondaryContainer : theme.accent, plain: "transparent" }[kind];
  const foreground = danger ? theme.danger : { prominent: theme.primaryForeground, secondary: android ? theme.onSecondaryContainer : theme.foreground, plain: theme.primary }[kind];
  const height = kind === "prominent" ? (android ? 60 : 56) : kind === "secondary" ? 52 : MIN_TOUCH_TARGET;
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
      <Text style={[styles.text, { color: foreground, fontFamily: kind === "plain" ? fonts.medium : fonts.semibold }]}>{title}</Text>
    </>
  );

  if (kind === "plain") {
    return (
      <Pressable
        accessibilityRole="button"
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

  // On iOS the step beside the main one is glass, as the system's own.
  if (kind === "secondary" && !android) {
    return (
      <AnimatedPressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} {...feel} style={[disabled ? styles.dim : null, press.style]}>
        <Glass style={[styles.button, { minHeight: height }]}>{content}</Glass>
      </AnimatedPressable>
    );
  }

  return (
    <AnimatedPressable
      accessibilityRole="button"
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
  button: { borderRadius: 999, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  dim: { opacity: 0.6 },
  text: { fontSize: 17 },
});
