import { Pressable, StyleSheet, Text } from "react-native";

import { fonts, MIN_TOUCH_TARGET, radius, spacing, useTheme } from "../tokens";

interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}

export function PrimaryButton({ title, onPress, disabled = false }: PrimaryButtonProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: theme.primary },
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.text, { color: theme.primaryForeground }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.5 },
  text: { fontSize: 16, fontFamily: fonts.medium },
});
