import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { openActa } from "../../lib/actas";
import { Button } from "../../lib/components/Button";
import { ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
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

function Value({ text }: { text: string }) {
  const theme = useTheme();
  return <Text style={[styles.value, { color: theme.mutedForeground }]}>{text}</Text>;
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
    openActa(session, id, setSession).catch((error: unknown) => {
      setFailure(errorMessage(error));
    });
  }

  return (
    <Screen title={param(params["title"])} onBack={back}>
      <ListGroup>
        <ListRow first title="Folio" trailing={<Value text={param(params["folio"])} />} />
        <ListRow title="Firmado" trailing={<Value text={signedAt === "" ? "" : signedStamp(signedAt)} />} />
        <ListRow title="Cómo" trailing={<Value text={how} />} />
        <ListRow title="Verificación" trailing={<Value text={param(params["verificationCode"])} />} />
      </ListGroup>
      <Text style={[styles.note, { color: theme.mutedForeground }]}>Cualquiera puede comprobar el acta con el código QR que trae impreso.</Text>
      <View style={styles.actions}>
        <Button title="Ver el acta" icon={ICONS.share} onPress={view} />
        <Text style={[styles.note, styles.center, { color: theme.mutedForeground }]}>PDF: guárdelo en Archivos o compártalo.</Text>
        {failure === null ? null : <Text accessibilityRole="alert" style={[styles.note, styles.center, { color: theme.danger }]}>{failure}</Text>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  value: { fontSize: 17, fontFamily: fonts.regular },
  note: { fontSize: 13, lineHeight: 18, fontFamily: fonts.regular, marginHorizontal: spacing.md },
  center: { textAlign: "center" },
  actions: { gap: spacing.sm, marginTop: spacing.md },
});
