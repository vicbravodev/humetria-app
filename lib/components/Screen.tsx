import type { ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { fonts, MIN_TOUCH_TARGET, spacing, useTheme } from "../tokens";
import { Icon, ICONS } from "./Icon";
import { PullRefresh } from "./PullRefresh";

interface ScreenProps {
  title: string;
  subtitle?: string;
  /** A page opened from another: «Regresar» above the title. */
  onBack?: () => void;
  /** A row above the title: Inicio names the company and opens the account. */
  top?: ReactNode;
  children: ReactNode;
  /** A page that reloads when pulled down: what its data asks again. */
  onRefresh?: () => Promise<unknown>;
}

/** A tab's page: large title on the grouped background, scrolling under the system's bars. */
export function Screen({ title, subtitle, onBack, top, children, onRefresh }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const background = Platform.OS === "android" ? theme.surface : theme.background;

  return (
    <View style={styles.page}>
      <ScrollView
        style={{ backgroundColor: background }}
        {...(onRefresh === undefined ? {} : { refreshControl: <PullRefresh onRefresh={onRefresh} /> })}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + 120 }]}
      >
        {onBack !== undefined ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Regresar"
            onPress={onBack}
            style={[styles.back, Platform.OS === "android" ? null : { backgroundColor: theme.card }]}
          >
            <Icon name={ICONS.back} color={theme.foreground} />
          </Pressable>
        ) : null}
        {top}
        <View style={styles.head}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>
            {title}
          </Text>
          {subtitle !== undefined ? <Text style={[styles.subtitle, { color: theme.mutedForeground }]}>{subtitle}</Text> : null}
        </View>
        {children}
      </ScrollView>
      {/* What scrolls passes under the clock and the battery, not over them. */}
      <View pointerEvents="none" style={[styles.statusBar, { height: insets.top, backgroundColor: background }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  statusBar: { position: "absolute", top: 0, left: 0, right: 0 },
  content: { paddingHorizontal: Platform.OS === "android" ? spacing.md : 20, gap: 18 },
  head: { gap: spacing.xs },
  back: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: 999, alignItems: "center", justifyContent: "center", marginBottom: -spacing.sm },
  title: { fontSize: Platform.OS === "android" ? 28 : 32, lineHeight: Platform.OS === "android" ? 36 : 38, fontFamily: fonts.semibold },
  subtitle: { fontSize: 16, fontFamily: fonts.regular },
});
