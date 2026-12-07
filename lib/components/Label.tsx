import type { ReactNode } from "react";
import { StyleSheet, Text } from "react-native";

import { fonts, useTheme } from "../tokens";

export function Label({ children }: { children: ReactNode }) {
  const theme = useTheme();

  return <Text style={[styles.label, { color: theme.foreground }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontFamily: fonts.medium },
});
