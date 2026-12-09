import type { ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MIN_TOUCH_TARGET, spacing, useTheme } from "../tokens";

interface SheetAction {
  label: string;
  /** What VoiceOver and TalkBack say, when the short label needs its object («Enviar a RH»). */
  accessibilityLabel?: string;
  disabled: boolean;
  onPress: () => void;
}

interface SheetProps {
  title: string;
  onClose: () => void;
  /** The step the form is for, at the top right (canvas «Corregir un día»: «Enviar»). */
  action?: SheetAction;
  children: ReactNode;
}

/** A form over the tabs: the system's sheet on iOS, a full page on Android, with «Cancelar» on top. */
export function Sheet({ title, onClose, action, children }: SheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const android = Platform.OS === "android";

  return (
    <View style={[styles.sheet, { backgroundColor: android ? theme.page : theme.card, paddingTop: android ? insets.top : 0 }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" hitSlop={8} style={styles.cancel} onPress={onClose}>
          <Text style={[styles.cancelText, { color: theme.acc }]}>Cancelar</Text>
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: theme.ink }]}>
          {title}
        </Text>
        {action === undefined ? (
          <View style={styles.cancel} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel ?? action.label}
            accessibilityState={{ disabled: action.disabled }}
            disabled={action.disabled}
            hitSlop={8}
            style={[styles.cancel, styles.action]}
            onPress={action.onPress}
          >
            <Text style={[styles.actionText, { color: action.disabled ? theme.ink3 : theme.acc }]}>{action.label}</Text>
          </Pressable>
        )}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.md, minHeight: 56 },
  cancel: { minWidth: 80, minHeight: MIN_TOUCH_TARGET, justifyContent: "center" },
  cancelText: { fontSize: 17, fontWeight: "400" },
  action: { alignItems: "flex-end" },
  actionText: { fontSize: 17, fontWeight: "600" },
  title: { flex: 1, textAlign: "center", fontSize: 17, fontWeight: "600" },
  content: { paddingHorizontal: Platform.OS === "android" ? spacing.md : 20, paddingTop: spacing.sm, gap: 18 },
});
