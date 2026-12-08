import type { ReactNode } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { fonts, spacing, useTheme } from "../tokens";

interface ScreenProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

/** A tab's page: large title on the grouped background, scrolling under the system's bars. */
export function Screen({ title, subtitle, children }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const background = Platform.OS === "android" ? theme.surface : theme.background;

  return (
    <ScrollView
      style={{ backgroundColor: background }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + 96 }]}
    >
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>
          {title}
        </Text>
        {subtitle !== undefined ? <Text style={[styles.subtitle, { color: theme.mutedForeground }]}>{subtitle}</Text> : null}
      </View>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Platform.OS === "android" ? spacing.md : 20, gap: 18 },
  head: { gap: spacing.xs },
  title: { fontSize: Platform.OS === "android" ? 28 : 32, lineHeight: Platform.OS === "android" ? 36 : 38, fontFamily: fonts.semibold },
  subtitle: { fontSize: 16, fontFamily: fonts.regular },
});
