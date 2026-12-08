import { useRouter } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Logo } from "../../components/entry/brand";
import { EntryFooter } from "../../components/entry/entry-footer";
import { readDevice } from "../../lib/auth";
import { Button } from "../../lib/components/Button";
import { ICONS } from "../../lib/components/Icon";
import { fonts, useTheme } from "../../lib/tokens";

/** The first screen: RH's link opens the app on its own; without it, scan the invitation or type its code. */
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
    <View testID="welcome-screen" style={[styles.page, { backgroundColor: theme.background }]}>
      <View style={styles.center}>
        <Logo />
        <Text style={[styles.promise, { color: theme.mutedForeground }]}>
          Marque su asistencia, vea su semana y firme sus documentos desde su teléfono.
        </Text>
      </View>
      <EntryFooter>
        <Button title="Escanear mi invitación" icon={ICONS.qr} onPress={() => { router.push("/scan-invitation"); }} />
        <Button title="Tengo un código de 8 letras" kind="plain" onPress={() => { router.push("/link-entry"); }} />
        <Text style={[styles.note, { color: theme.mutedForeground }]}>
          ¿Le llegó un enlace por WhatsApp o correo? Tóquelo y se abrirá aquí.
        </Text>
      </EntryFooter>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 16 },
  promise: { fontSize: 17, lineHeight: 24, fontFamily: fonts.regular, textAlign: "center" },
  note: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular, textAlign: "center", marginHorizontal: 8, marginTop: 4 },
});
