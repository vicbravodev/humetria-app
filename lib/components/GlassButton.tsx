import type { ReactNode } from "react";
import { Pressable, StyleSheet } from "react-native";

import { MIN_TOUCH_TARGET } from "../tokens";
import { Glass } from "./Glass";

interface GlassButtonProps {
  label: string;
  onPress: () => void;
  children: ReactNode;
}

/** The round glass button at the top of a page: back, or the person's account. */
export function GlassButton({ label, onPress, children }: GlassButtonProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => (pressed ? styles.pressed : null)}>
      <Glass style={styles.circle}>{children}</Glass>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: 999, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  pressed: { opacity: 0.7 },
});
