import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { openActa } from "../../lib/actas";
import { Button } from "../../lib/components/Button";
import { ICONS } from "../../lib/components/Icon";
import { ListGroup } from "../../lib/components/ListGroup";
import { Screen } from "../../lib/components/Screen";
import { errorMessage } from "../../lib/error-messages";
import { actaHow, signedStamp } from "../../lib/signatures";
import { fonts, spacing, useTheme } from "../../lib/tokens";

function back() {
  router.back();
}

function param(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

/** A label and its value on one line: the label keeps its word whole, the value gives way. */
function Row({ label, value, first = false }: { label: string; value: string; first?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}>
      <Text numberOfLines={1} style={[styles.label, { color: theme.foreground }]}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.value, { color: theme.mutedForeground }]}>{value}</Text>
    </View>
  );
}

/** An acta of «Mis firmas»: its folio, when and how, and the acta itself as a PDF. */
export default function ActaScreen() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const setSession = useSession((state) => state.setSession);
  const params = useLocalSearchParams();
  const [failure, setFailure] = useState<string | null>(null);
  const id = param(params["id"]);
  const signedAt = param(params["signedAt"]);
  const how = actaHow({ method: param(params["method"]), traced: param(params["traced"]) === "1" });

  function view() {
    if (session === null) return;
    setFailure(null);
    openActa(session, { id, folio: param(params["folio"]) }, setSession).catch((error: unknown) => {
      setFailure(errorMessage(error));
    });
  }

  return (
    <Screen title={param(params["title"])} onBack={back}>
      <ListGroup>
        <Row first label="Folio" value={param(params["folio"])} />
        <Row label="Firmado" value={signedAt === "" ? "" : signedStamp(signedAt)} />
        <Row label="Cómo" value={how} />
        <Row label="Verificación" value={param(params["verificationCode"])} />
      </ListGroup>
      <Text style={[styles.note, { color: theme.mutedForeground }]}>Cualquiera puede comprobar el acta con el código QR que trae impreso.</Text>
      <View style={styles.actions}>
        <Button title="Ver el acta" icon={ICONS.share} onPress={view} />
        <Text style={[styles.note, styles.center, { color: theme.mutedForeground }]}>{Platform.OS === "ios" ? "PDF: guárdelo en Archivos o compártalo." : "PDF: guárdelo en su teléfono o compártalo."}</Text>
        {failure === null ? null : <Text accessibilityRole="alert" style={[styles.note, styles.center, { color: theme.danger }]}>{failure}</Text>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: spacing.md },
  label: { flexShrink: 0, fontSize: 17, fontFamily: fonts.regular },
  value: { flex: 1, textAlign: "right", fontSize: 17, fontFamily: fonts.regular },
  note: { fontSize: 13, lineHeight: 18, fontFamily: fonts.regular, marginHorizontal: spacing.md },
  center: { textAlign: "center" },
  actions: { gap: spacing.sm, marginTop: spacing.md },
});
