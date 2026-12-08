import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EntryFooter } from "../entry/entry-footer";
import { Button } from "../../lib/components/Button";
import { GlassButton } from "../../lib/components/GlassButton";
import { Icon, ICONS } from "../../lib/components/Icon";
import type { AgreementSection } from "../../lib/agreement-sections";
import { fonts, useTheme } from "../../lib/tokens";

interface AgreementReadProps {
  company: string | null;
  sections: AgreementSection[];
  notice: string | null;
  onBack: () => void;
  onSign: () => void;
}

/** Step 1 of 2: the whole agreement in one card, by section, with «Firmar el acuerdo» fixed at the bottom. */
export function AgreementRead({ company, sections, notice, onBack, onSign }: AgreementReadProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const subtitle = company === null ? "Versión vigente" : `${company} · versión vigente`;

  return (
    <View style={[styles.page, { backgroundColor: Platform.OS === "android" ? theme.surface : theme.background }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 14 }]}>
        <View style={styles.top}>
          <GlassButton label="Atrás" onPress={onBack}>
            <Icon name={ICONS.back} color={theme.foreground} />
          </GlassButton>
          <Text style={[styles.step, { color: theme.mutedForeground }]}>1 de 2 · Leer</Text>
        </View>
        <View style={styles.head}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>Acuerdo de registro electrónico</Text>
          <Text style={[styles.subtitle, { color: theme.mutedForeground }]}>{subtitle}</Text>
        </View>
        {notice !== null ? (
          <Text accessibilityRole="alert" style={[styles.notice, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text>
        ) : null}
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          {sections.map((section, index) => (
            <View key={index} style={styles.section}>
              {section.heading !== null ? (
                <Text accessibilityRole="header" style={[styles.heading, { color: theme.foreground }]}>{section.heading}</Text>
              ) : null}
              <Text style={[styles.text, { color: section.heading === null ? theme.foreground : theme.mutedForeground }]}>{section.text}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={[styles.bar, { borderTopColor: theme.separator, backgroundColor: Platform.OS === "android" ? theme.surface : theme.background }]}>
        <EntryFooter>
          <Button title="Firmar el acuerdo" onPress={onSign} />
          <Text style={[styles.once, { color: theme.mutedForeground }]}>Se firma una vez por versión.</Text>
        </EntryFooter>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  step: { fontSize: 14, fontFamily: fonts.regular },
  head: { gap: 4 },
  title: { fontSize: 28, lineHeight: 34, fontFamily: fonts.semibold },
  subtitle: { fontSize: 15, lineHeight: 20, fontFamily: fonts.regular },
  notice: { fontSize: 15, fontFamily: fonts.medium, padding: 12, borderRadius: 16, overflow: "hidden" },
  card: { borderRadius: 26, padding: 20, gap: 16 },
  section: { gap: 4 },
  heading: { fontSize: 17, lineHeight: 22, fontFamily: fonts.semibold },
  text: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular },
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  once: { fontSize: 13, textAlign: "center", fontFamily: fonts.regular },
});
