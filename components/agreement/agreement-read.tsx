import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EntryFooter } from "../entry/entry-footer";
import { Button } from "../../lib/components/Button";
import { GlassButton } from "../../lib/components/GlassButton";
import { Icon, ICONS } from "../../lib/components/Icon";
import { Note } from "../../lib/components/Note";
import type { AgreementSection } from "../../lib/agreement-sections";
import { type, useTheme } from "../../lib/tokens";
import type { HomeCompany } from "../../types/worker";
import { AgreementPaper, SignSteps } from "./agreement-paper";

interface AgreementReadProps {
  company: HomeCompany | null;
  version: number;
  sections: AgreementSection[];
  /** The agreement changed while the person read: the new one is here and the notice says so. */
  changed: boolean;
  /** Why the last signature did not go. */
  notice: string | null;
  step: 1 | 2;
  onBack: () => void;
  onSign: () => void;
}

/** Step 1 of 2: the agreement as paper with the company's letterhead, «Firmar el acuerdo» fixed at the bottom. */
export function AgreementRead({ company, version, sections, changed, notice, step, onBack, onSign }: AgreementReadProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.page, { backgroundColor: theme.page }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}>
        <View style={styles.top}>
          <GlassButton label="Atrás" onPress={onBack}>
            <Icon name={ICONS.back} color={theme.ink} />
          </GlassButton>
        </View>
        <View style={styles.head}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>Acuerdo de registro electrónico</Text>
          <Text style={[styles.subtitle, { color: theme.ink2 }]}>Lo firma una vez antes de su primera marca.</Text>
        </View>
        <SignSteps step={step} />
        {changed ? <Note kind="warn" lead="El acuerdo cambió.">Léalo de nuevo antes de firmar.</Note> : null}
        {notice !== null ? <Note kind="warn">{notice}</Note> : null}
        <AgreementPaper company={company} version={`Versión ${String(version)}`} sections={sections} />
      </ScrollView>
      <View style={{ backgroundColor: theme.page }}>
        <EntryFooter>
          <Button title="Firmar el acuerdo" icon={ICONS.signature} onPress={onSign} />
          <Text style={[styles.once, { color: theme.ink2 }]}>Se firma una vez por versión. Su acta queda en Mis firmas.</Text>
        </EntryFooter>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  top: { flexDirection: "row", minHeight: 44, alignItems: "center", paddingHorizontal: 4 },
  head: { gap: 4, paddingHorizontal: 4 },
  title: { ...type.largeTitle, fontSize: Platform.OS === "android" ? 28 : 30, lineHeight: Platform.OS === "android" ? 36 : 36 },
  subtitle: { fontSize: 15, lineHeight: 20 },
  once: { fontSize: 13, lineHeight: 18, textAlign: "center" },
});
