import type { ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MIN_TOUCH_TARGET, spacing, type, useTheme } from "../tokens";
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
  /** Beside the large title, at its right (Semana's «Vacaciones»). */
  trailing?: ReactNode;
  /** A page whose top says what it is by itself (Cuenta's badge): the title stays for the screen reader only. */
  titleHidden?: boolean;
}

/** A tab's page: large title on the grouped background, scrolling under the system's bars. */
export function Screen({ title, subtitle, onBack, top, trailing, children, onRefresh, titleHidden = false }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const background = theme.page;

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
            <Icon name={ICONS.back} color={theme.ink} />
          </Pressable>
        ) : null}
        {top}
        {titleHidden ? (
          <Text accessibilityRole="header" style={styles.hidden}>
            {title}
          </Text>
        ) : (
          <View style={styles.head}>
            <View style={styles.titleRow}>
              <Text accessibilityRole="header" style={[styles.title, styles.titleText, { color: theme.ink }]}>
                {title}
              </Text>
              {trailing}
            </View>
            {subtitle !== undefined ? <Text style={[styles.subtitle, { color: theme.ink2 }]}>{subtitle}</Text> : null}
          </View>
        )}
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
  // The system's letter, as the platform's large title (Humetría's letter is only for figures).
  title: type.largeTitle,
  titleRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 },
  titleText: { flexShrink: 1 },
  subtitle: { fontSize: 15, lineHeight: 20 },
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0 },
});
