import { useRouter } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Badge } from "../../components/entry/badge";
import { EntryFooter } from "../../components/entry/entry-footer";
import { readDevice } from "../../lib/auth";
import { Button } from "../../lib/components/Button";
import { ICONS } from "../../lib/components/Icon";
import { type, useTheme } from "../../lib/tokens";

/** The first screen: a badge in blank, what the app will be; RH's link opens the app on its own, or scan or type the invitation. */
export default function Welcome() {
  const router = useRouter();
  const theme = useTheme();

  // A phone already registered goes to its key.
  useEffect(() => {
    void readDevice().then((device) => {
      if (device !== null) router.replace("/passkey-login");
    });
  }, [router]);

  return (
    <View testID="welcome-screen" style={[styles.page, { backgroundColor: theme.page }]}>
      <View style={styles.center}>
        <Badge company={null} />
        <View style={styles.words}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>Su gafete de trabajo, en su teléfono</Text>
          <Text style={[styles.promise, { color: theme.ink2 }]}>
            Marque su asistencia, vea su semana y firme sus documentos. Lo primero: la invitación que le dio Recursos Humanos.
          </Text>
        </View>
      </View>
      <EntryFooter>
        <Button title="Escanear mi invitación" icon={ICONS.qr} onPress={() => { router.push("/scan-invitation"); }} />
        <Button title="Tengo un código de 8 letras" kind="plain" onPress={() => { router.push("/link-entry"); }} />
        <Text style={[styles.note, { color: theme.ink2 }]}>¿Le llegó un enlace por WhatsApp o correo? Tóquelo y se abre aquí.</Text>
      </EntryFooter>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 28 },
  words: { gap: 8 },
  title: { ...type.largeTitle, fontSize: 28, lineHeight: 34, textAlign: "center" },
  promise: { fontSize: 16, lineHeight: 22, textAlign: "center" },
  note: { fontSize: 13, lineHeight: 18, textAlign: "center", marginHorizontal: 8 },
});
