import type { ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MIN_TOUCH_TARGET, spacing, useTheme } from "../tokens";
import { Icon, ICONS } from "./Icon";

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
  /** Presented over the whole screen (not as the system's page sheet): its bar sits below the clock and the Dynamic Island. */
  fullScreen?: boolean;
  children: ReactNode;
}

/** Material's top app bar for a full-screen form: close on the left, the title after it, the step as a text button. */
function AndroidBar({ title, onClose, action }: Omit<SheetProps, "children">) {
  const theme = useTheme();
  return (
    <View style={styles.androidBar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancelar" hitSlop={4} android_ripple={{ color: theme.line, borderless: true, radius: 24 }} style={styles.androidClose} onPress={onClose}>
        <Icon name={ICONS.close} color={theme.ink} size={24} />
      </Pressable>
      <Text accessibilityRole="header" numberOfLines={1} style={[styles.androidTitle, { color: theme.ink }]}>
        {title}
      </Text>
      {action === undefined ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel ?? action.label}
          accessibilityState={{ disabled: action.disabled }}
          disabled={action.disabled}
          android_ripple={{ color: theme.line }}
          style={styles.androidAction}
          onPress={action.onPress}
        >
          <Text style={[styles.androidActionText, { color: action.disabled ? theme.ink3 : theme.acc }]}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * A form over the tabs: the system's sheet on iOS with «Cancelar» on top, a full page with Material's bar on Android. A page sheet
 * (the system's «modal») starts below the status bar by itself; one over the whole screen (`fullScreen`) leaves the safe area on top.
 */
export function Sheet({ title, onClose, action, fullScreen = false, children }: SheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const android = Platform.OS === "android";
  const bar = { title, onClose, ...(action === undefined ? {} : { action }) };

  return (
    <View testID="sheet" style={[styles.sheet, { backgroundColor: android ? theme.page : theme.card, paddingTop: android || fullScreen ? insets.top : 0 }]}>
      {android ? <AndroidBar {...bar} /> : (
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" hitSlop={8} style={styles.cancel} onPress={onClose}>
          <Text maxFontSizeMultiplier={BAR_TEXT_LIMIT} numberOfLines={1} style={[styles.cancelText, { color: theme.acc }]}>Cancelar</Text>
        </Pressable>
        <Text accessibilityRole="header" maxFontSizeMultiplier={BAR_TEXT_LIMIT} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.title, { color: theme.ink }]}>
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
            <Text maxFontSizeMultiplier={BAR_TEXT_LIMIT} numberOfLines={1} style={[styles.actionText, { color: action.disabled ? theme.ink3 : theme.acc }]}>{action.label}</Text>
          </Pressable>
        )}
      </View>
      )}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        {children}
      </ScrollView>
    </View>
  );
}

/** The bar's words grow only so far with large text, as the system's navigation bar: the page below takes the rest. */
const BAR_TEXT_LIMIT = 1.3;

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, minHeight: 56 },
  cancel: { minWidth: 80, minHeight: MIN_TOUCH_TARGET, justifyContent: "center" },
  cancelText: { fontSize: 17, fontWeight: "400" },
  action: { alignItems: "flex-end" },
  actionText: { fontSize: 17, fontWeight: "600" },
  title: { flex: 1, textAlign: "center", fontSize: 17, fontWeight: "600" },
  androidBar: { flexDirection: "row", alignItems: "center", minHeight: 64, paddingHorizontal: 4, gap: 4 },
  androidClose: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  androidTitle: { flex: 1, fontSize: 22, fontWeight: "400", paddingHorizontal: 8 },
  androidAction: { minHeight: 40, paddingHorizontal: 12, borderRadius: 20, justifyContent: "center", marginRight: 8, overflow: "hidden" },
  androidActionText: { fontSize: 14, fontWeight: "500", letterSpacing: 0.1 },
  content: { paddingHorizontal: Platform.OS === "android" ? spacing.md : 20, paddingTop: spacing.sm, gap: 18 },
});
