import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { radius, spacing, useTheme } from "../tokens";

interface CardProps {
  children: ReactNode;
  testID?: string;
}

export function Card({ children, testID }: CardProps) {
  const theme = useTheme();

  return (
    <View
      {...(testID !== undefined ? { testID } : {})}
      style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
});
