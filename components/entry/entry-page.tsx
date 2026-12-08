import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassButton } from "../../lib/components/GlassButton";
import { Icon, ICONS } from "../../lib/components/Icon";
import { fonts, useTheme } from "../../lib/tokens";
import { BrandSymbol } from "./brand";
import { EntryFooter } from "./entry-footer";

interface EntryPageProps {
  title: string;
  subtitle: string;
  /** Back to the page before, in glass at the top; without it the symbol leads. */
  onBack?: () => void;
  footer: ReactNode;
  children: ReactNode;
}

/** A page of entering: the symbol (or back), a large title, the content, and its step at the bottom. */
export function EntryPage({ title, subtitle, onBack, footer, children }: EntryPageProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    // The keyboard pushes the step up instead of covering it: «Continuar» stays in sight while the code is typed.
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={[styles.page, { backgroundColor: Platform.OS === "android" ? theme.surface : theme.background }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingTop: insets.top + 14 }]}>
        {onBack !== undefined ? (
          <View style={styles.top}>
            <GlassButton label="Atrás" onPress={onBack}>
              <Icon name={ICONS.back} color={theme.foreground} />
            </GlassButton>
            <BrandSymbol />
          </View>
        ) : (
          <BrandSymbol size={40} />
        )}
        <View style={styles.head}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: theme.mutedForeground }]}>{subtitle}</Text>
        </View>
        {children}
      </ScrollView>
      <EntryFooter>{footer}</EntryFooter>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 20 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  head: { gap: 6 },
  title: { fontSize: 32, lineHeight: 38, fontFamily: fonts.semibold, letterSpacing: -0.3 },
  subtitle: { fontSize: 16, lineHeight: 22, fontFamily: fonts.regular },
});
