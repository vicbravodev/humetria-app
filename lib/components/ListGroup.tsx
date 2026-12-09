import type { ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { MIN_TOUCH_TARGET, spacing, useTheme } from "../tokens";

interface ListGroupProps {
  title?: string;
  children: ReactNode;
}

/** Inset grouped list on iOS; a filled card list on Android. */
export function ListGroup({ title, children }: ListGroupProps) {
  const theme = useTheme();
  const android = Platform.OS === "android";

  return (
    <View style={styles.group}>
      {title !== undefined ? (
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.mutedForeground, textTransform: android ? "none" : "uppercase" }]}>
          {title}
        </Text>
      ) : null}
      <View style={[styles.box, { backgroundColor: android ? theme.container : theme.card, borderRadius: android ? 16 : 26 }]}>
        {children}
      </View>
    </View>
  );
}

interface ListRowProps {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  accessibilityLabel?: string;
  onPress?: () => void;
  first?: boolean;
  /** The row that is chosen right now (the hour the wheel turns). */
  selected?: boolean;
}

export function ListRow({ title, subtitle, leading, trailing, accessibilityLabel, onPress, first = false, selected = false }: ListRowProps) {
  const theme = useTheme();
  const body = (
    <View style={[styles.row, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}>
      {leading}
      <View style={styles.text}>
        <Text style={[styles.title, { color: theme.foreground }]}>{title}</Text>
        {subtitle !== undefined ? <Text style={[styles.subtitle, { color: theme.mutedForeground }]}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </View>
  );

  if (onPress === undefined) return body;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} accessibilityState={{ selected }} onPress={onPress} android_ripple={{ color: theme.separator }}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  heading: { fontSize: 13, fontWeight: "500", marginHorizontal: spacing.md, letterSpacing: 0.2 },
  box: { overflow: "hidden" },
  row: { minHeight: MIN_TOUCH_TARGET + 12, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: spacing.md, paddingVertical: 10 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 17, fontWeight: "400" },
  subtitle: { fontSize: 14, fontWeight: "400" },
});
