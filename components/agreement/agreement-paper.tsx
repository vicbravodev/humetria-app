import { Platform, StyleSheet, Text, View } from "react-native";

import type { AgreementSection } from "../../lib/agreement-sections";
import { useTheme } from "../../lib/tokens";
import type { HomeCompany } from "../../types/worker";
import { LogoChip } from "../home/logo-chip";

/** The document as a sheet of paper: the company's letterhead and its version, then each section. */
export function AgreementPaper({ company, version, sections }: { company: HomeCompany | null; version: string; sections: AgreementSection[] }) {
  const theme = useTheme();
  return (
    <View style={[styles.paper, { backgroundColor: theme.card, borderColor: theme.line }]}>
      <View style={[styles.head, { borderBottomColor: theme.line }]}>
        {company === null ? <View /> : <LogoChip company={company} outlined onPaper />}
        <Text style={[styles.version, { color: theme.ink2 }]}>{version}</Text>
      </View>
      {sections.map((section, index) => (
        <View key={index} style={styles.section}>
          {section.heading !== null ? (
            <Text accessibilityRole="header" style={[styles.heading, { color: theme.ink }]}>{section.heading}</Text>
          ) : null}
          <Text style={[styles.text, { color: section.heading === null ? theme.ink : theme.ink2 }]}>{section.text}</Text>
        </View>
      ))}
    </View>
  );
}

/** «1 de 2 · Leer»: two bars, the steps of signing. */
export function SignSteps({ step }: { step: 1 | 2 }) {
  const theme = useTheme();
  return (
    <View style={styles.steps}>
      <View style={[styles.bar, { backgroundColor: theme.acc }]} />
      <View style={[styles.bar, { backgroundColor: step === 2 ? theme.acc : theme.line }]} />
      <Text style={[styles.stepText, { color: theme.ink2 }]}>{step === 1 ? "1 de 2 · Leer" : "2 de 2 · Firmar"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { borderRadius: Platform.OS === "android" ? 16 : 20, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 18, gap: 14 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  version: { fontSize: 13, lineHeight: 18, fontWeight: "600", fontVariant: ["tabular-nums"] },
  section: { gap: 4 },
  heading: { fontSize: 16, lineHeight: 21, fontWeight: "600" },
  text: { fontSize: 15, lineHeight: 21 },
  steps: { flexDirection: "row", alignItems: "center", gap: 8 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  stepText: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
});
