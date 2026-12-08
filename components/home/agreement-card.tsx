import { router } from "expo-router";
import { Platform, StyleSheet, Text, View } from "react-native";

import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { fonts, useTheme } from "../../lib/tokens";

/** Before any marking, the agreement (criterio 5.1): Inicio asks for it in place of the day. */
export function AgreementCard() {
  const theme = useTheme();
  const android = Platform.OS === "android";

  return (
    <View style={[styles.card, { backgroundColor: android ? theme.container : theme.card, borderRadius: android ? 24 : 26 }]}>
      <View style={styles.center}>
        <View style={[styles.tile, { backgroundColor: theme.accent }]}>
          <Icon name={ICONS.signature} color={theme.primary} size={28} />
        </View>
        <Text style={[styles.title, { color: theme.foreground }]}>Falta firmar su acuerdo</Text>
        <Text style={[styles.detail, { color: theme.mutedForeground }]}>Sin la firma no se puede marcar</Text>
      </View>
      <Button title="Leer y firmar mi acuerdo" onPress={() => { router.push("/agreement"); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 14 },
  center: { alignItems: "center", gap: 8, paddingTop: 4 },
  tile: { width: 56, height: 56, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 20, fontFamily: fonts.semibold, marginTop: 6, textAlign: "center" },
  detail: { fontSize: 15, fontFamily: fonts.regular, textAlign: "center" },
});
