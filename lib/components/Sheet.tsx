import type { ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { fonts, MIN_TOUCH_TARGET, spacing, useTheme } from "../tokens";

interface SheetProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** A form over the tabs: the system's sheet on iOS, a full page on Android, with «Cancelar» on top. */
export function Sheet({ title, onClose, children }: SheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const android = Platform.OS === "android";

  return (
    <View style={[styles.sheet, { backgroundColor: android ? theme.surface : theme.background, paddingTop: android ? insets.top : 0 }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" hitSlop={8} style={styles.cancel} onPress={onClose}>
          <Text style={[styles.cancelText, { color: theme.primary }]}>Cancelar</Text>
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: theme.foreground }]}>
          {title}
        </Text>
        <View style={styles.cancel} />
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
  cancelText: { fontSize: 17, fontFamily: fonts.regular },
  title: { flex: 1, textAlign: "center", fontSize: 17, fontFamily: fonts.semibold },
  content: { paddingHorizontal: Platform.OS === "android" ? spacing.md : 20, paddingTop: spacing.sm, gap: 18 },
});
