import { Pressable, StyleSheet, Text } from "react-native";

import { fonts, MIN_TOUCH_TARGET, radius, spacing, useTheme } from "../tokens";

interface OutlineButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}

export function OutlineButton({ title, onPress, disabled = false }: OutlineButtonProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: theme.card, borderColor: theme.border },
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.text, { color: theme.foreground }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.5 },
  text: { fontSize: 16, fontFamily: fonts.medium },
});
