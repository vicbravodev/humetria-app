import type { ReactNode } from "react";
import { StyleSheet, Text } from "react-native";

import { fonts, useTheme } from "../tokens";

interface BodyTextProps {
  children: ReactNode;
  muted?: boolean;
}

export function BodyText({ children, muted = false }: BodyTextProps) {
  const theme = useTheme();

  return (
    <Text style={[styles.body, { color: muted ? theme.mutedForeground : theme.foreground }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 16, fontFamily: fonts.regular },
});
