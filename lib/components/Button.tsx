import { Platform, Pressable, StyleSheet, Text } from "react-native";

import { fonts, MIN_TOUCH_TARGET, useTheme } from "../tokens";

export type ButtonKind = "prominent" | "secondary" | "plain";

interface ButtonProps {
  title: string;
  onPress: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  danger?: boolean;
}

/**
 * The platform's buttons: a full capsule for the main step (iOS prominent, Material filled), a tinted one beside it
 * (glass / tonal) and plain text for the small step.
 */
export function Button({ title, onPress, kind = "prominent", disabled = false, danger = false }: ButtonProps) {
  const theme = useTheme();
  const android = Platform.OS === "android";
  const background = { prominent: theme.primary, secondary: android ? theme.secondaryContainer : theme.accent, plain: "transparent" }[kind];
  const foreground = danger ? theme.danger : { prominent: theme.primaryForeground, secondary: android ? theme.onSecondaryContainer : theme.foreground, plain: theme.primary }[kind];
  const height = kind === "prominent" ? (android ? 60 : 56) : kind === "secondary" ? 52 : MIN_TOUCH_TARGET;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: theme.separator, borderless: false }}
      style={({ pressed }) => [styles.button, { minHeight: height, backgroundColor: background }, (pressed || disabled) && styles.dim]}
    >
      <Text style={[styles.text, { color: foreground, fontFamily: kind === "plain" ? fonts.medium : fonts.semibold }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  dim: { opacity: 0.6 },
  text: { fontSize: 17 },
});
