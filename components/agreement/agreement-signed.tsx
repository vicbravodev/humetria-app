import { Platform, StyleSheet, Text, View } from "react-native";

import { EntryFooter } from "../entry/entry-footer";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { fonts, useTheme } from "../../lib/tokens";

interface AgreementSignedProps {
  /** «7 dic · 9:01». */
  signedAt: string;
  traced: boolean;
  /** The acta's folio; null when another signature accepted it first. */
  folio: string | null;
  /** Why «Ver el acta» did not open, said under it. */
  failure: string | null;
  /** «Ver el acta», or «Preparando el acta…» while the PDF is made. */
  actaTitle: string;
  opening: boolean;
  onMark: () => void;
  onActa: () => void;
}

function Row({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, last ? null : { borderBottomColor: theme.separator, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Text style={[styles.label, { color: theme.foreground }]}>{label}</Text>
      <Text style={[styles.value, { color: theme.mutedForeground }]}>{value}</Text>
    </View>
  );
}

/** The agreement signed: its folio, when and how, back to mark, and its acta as a PDF. */
export function AgreementSigned({ signedAt, traced, folio, failure, actaTitle, opening, onMark, onActa }: AgreementSignedProps) {
  const theme = useTheme();

  return (
    <View style={[styles.page, { backgroundColor: Platform.OS === "android" ? theme.surface : theme.background }]}>
      <View style={styles.middle}>
        <View style={[styles.circle, { backgroundColor: theme.accent }]}>
          <Icon name={ICONS.check} color={theme.primary} size={44} />
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>Acuerdo firmado</Text>
        <Text style={[styles.text, { color: theme.mutedForeground }]}>Ya puede marcar con este teléfono. Su acta queda en Cuenta.</Text>
        <View style={[styles.list, { backgroundColor: theme.card }]}>
          {folio === null ? null : <Row label="Folio" value={folio} />}
          <Row label="Firmado" value={signedAt} />
          <Row label="Cómo" value={traced ? "Trazo y su llave" : "Solo su llave"} last />
        </View>
      </View>
      <EntryFooter>
        <Button title="Ir a marcar" onPress={onMark} />
        {folio === null ? null : <Button kind="plain" title={actaTitle} disabled={opening} onPress={onActa} />}
        {failure === null ? null : (
          <Text accessibilityRole="alert" style={[styles.failure, { color: theme.danger }]}>
            {failure}
          </Text>
        )}
      </EntryFooter>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 10 },
  circle: { width: 84, height: 84, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 28, lineHeight: 34, fontFamily: fonts.semibold, marginTop: 10 },
  text: { fontSize: 17, lineHeight: 24, fontFamily: fonts.regular, textAlign: "center" },
  list: { alignSelf: "stretch", borderRadius: 26, overflow: "hidden", marginTop: 10 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 52, paddingHorizontal: 16, paddingVertical: 8, gap: 12 },
  label: { flex: 1, fontSize: 17, fontFamily: fonts.regular },
  value: { fontSize: 17, fontFamily: fonts.regular },
  failure: { fontSize: 15, fontFamily: fonts.regular, textAlign: "center" },
});
