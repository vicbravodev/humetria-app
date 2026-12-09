import { Platform, StyleSheet, Text, View } from "react-native";

import { BottomSheet } from "../../lib/components/BottomSheet";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { useTheme } from "../../lib/tokens";

interface KeyOnlyProps {
  name: string;
  busy: boolean;
  onSign: () => void;
  onTrace: () => void;
}

/** When the person cannot trace: a sheet over the paper; they sign with the key alone, and the acta says so with their name. */
export function KeyOnly({ name, busy, onSign, onTrace }: KeyOnlyProps) {
  const theme = useTheme();

  return (
    <BottomSheet scrim onDismiss={onTrace}>
      <View style={styles.middle}>
        <View style={[styles.tile, { backgroundColor: theme.soft }]}>
          <Icon name={ICONS.key} color={theme.onSoft} size={30} />
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>Firmar solo con su llave</Text>
        <Text style={[styles.text, { color: theme.ink2 }]}>
          Vale igual. El acta dirá que no trazó y mostrará su nombre: <Text style={[styles.name, { color: theme.ink }]}>{name}</Text>.
        </Text>
      </View>
      <Button title="Firmar con mi llave" icon={ICONS.key} disabled={busy} onPress={onSign} />
      <Button title="Volver a trazar" kind="plain" onPress={onTrace} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  middle: { alignItems: "center", gap: 10, paddingTop: 16, paddingBottom: 8 },
  tile: { width: 60, height: 60, borderRadius: Platform.OS === "android" ? 30 : 18, alignItems: "center", justifyContent: "center" },
  title: Platform.OS === "android" ? { fontSize: 22, lineHeight: 28, marginTop: 6 } : { fontSize: 22, lineHeight: 28, fontWeight: "700", marginTop: 6 },
  text: { fontSize: 15, lineHeight: 21, textAlign: "center" },
  name: { fontWeight: "700" },
});
