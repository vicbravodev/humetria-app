import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../lib/components/Button";
import { ICONS } from "../../lib/components/Icon";
import { Enter } from "../../lib/components/Motion";
import { Stamp } from "../../lib/components/Stamp";
import { radius, type, useTheme } from "../../lib/tokens";

interface AgreementSignedProps {
  /** «8:58» and «9 dic 2026», in the center's zone. */
  time: string;
  date: string;
  company: string | null;
  /** «9 dic 2026 · 8:58», in the list. */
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

function Row({ label, value, first = false, figure = false }: { label: string; value: string; first?: boolean; figure?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, first ? null : { borderTopColor: theme.line, borderTopWidth: StyleSheet.hairlineWidth }]}>
      <Text style={[styles.label, { color: theme.ink }]}>{label}</Text>
      <Text style={[styles.value, figure ? styles.figure : null, { color: theme.ink2 }]}>{value}</Text>
    </View>
  );
}

/** The agreement signed: its stamp falls on the company's band; the folio, when and how; back to mark, and its acta. */
export function AgreementSigned({ time, date, company, signedAt, traced, folio, failure, actaTitle, opening, onMark, onActa }: AgreementSignedProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const android = Platform.OS === "android";
  const bottom = (company === null ? date : `${company} · ${date}`).toUpperCase();
  const how = traced ? "Trazo y su llave" : "Solo su llave";

  return (
    <View style={[styles.page, { backgroundColor: theme.page }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 140 }} bounces={false}>
        <View style={[styles.band, { backgroundColor: theme.band, paddingTop: insets.top + 20 }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.onBand }]}>Acuerdo firmado</Text>
          <Stamp time={time} top="ACUERDO · FIRMADO" bottom={bottom} ink={theme.onBand} size={214} label={`Sello: acuerdo firmado, ${date}, ${time}`} />
        </View>
        <Enter index={1}>
          <View style={styles.words}>
            <Text style={[styles.head, { color: theme.ink }]}>Ya puede marcar con este teléfono</Text>
            <Text style={[styles.body, { color: theme.ink2 }]}>Su acta queda en Cuenta › Mis firmas.</Text>
            <View style={[styles.list, { backgroundColor: theme.card, borderRadius: android ? 16 : radius.card }]}>
              {folio === null ? null : <Row label="Folio" value={folio} figure first />}
              <Row label="Firmado" value={signedAt} first={folio === null} />
              <Row label="Cómo" value={how} />
            </View>
          </View>
        </Enter>
      </ScrollView>
      <View style={[styles.foot, { bottom: insets.bottom + (android ? 16 : 8), left: android ? 16 : 20, right: android ? 16 : 20 }]}>
        <Button title="Ir a marcar" onPress={onMark} />
        {folio === null ? null : <Button kind="plain" title={actaTitle} icon={ICONS.document} disabled={opening} onPress={onActa} />}
        {failure === null ? null : (
          <Text accessibilityRole="alert" style={[styles.failure, { color: theme.danger }]}>
            {failure}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  band: { alignItems: "center", gap: 16, paddingHorizontal: 20, paddingBottom: 34 },
  title: { ...type.headline, textAlign: "center" },
  words: { paddingHorizontal: 20, paddingTop: 20 },
  head: { fontSize: 22, lineHeight: 28, fontWeight: Platform.OS === "android" ? "400" : "700" },
  body: { marginTop: 6, marginBottom: 16, fontSize: 15, lineHeight: 20 },
  list: { overflow: "hidden" },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, minHeight: 50, paddingHorizontal: 16 },
  label: { fontSize: 16, lineHeight: 21 },
  value: { fontSize: 16, lineHeight: 21, flexShrink: 1, textAlign: "right" },
  figure: { fontFamily: "Figtree-Medium", fontVariant: ["tabular-nums"] },
  foot: { position: "absolute", gap: 6 },
  failure: { fontSize: 15, textAlign: "center" },
});
