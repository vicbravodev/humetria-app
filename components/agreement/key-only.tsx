import { Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EntryFooter } from "../entry/entry-footer";
import { Button } from "../../lib/components/Button";
import { GlassButton } from "../../lib/components/GlassButton";
import { Icon, ICONS } from "../../lib/components/Icon";
import { fonts, useTheme } from "../../lib/tokens";

interface KeyOnlyProps {
  name: string;
  busy: boolean;
  onSign: () => void;
  onTrace: () => void;
}

/** When the person cannot trace: they sign with the key alone, and the acta says so with their name. */
export function KeyOnly({ name, busy, onSign, onTrace }: KeyOnlyProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.page, { backgroundColor: Platform.OS === "android" ? theme.surface : theme.background }]}>
      <View style={[styles.top, { paddingTop: insets.top + 14 }]}>
        <GlassButton label="Atrás" onPress={onTrace}>
          <Icon name={ICONS.back} color={theme.foreground} />
        </GlassButton>
      </View>
      <View style={styles.middle}>
        <View style={[styles.badge, { backgroundColor: theme.accent }]}>
          <Icon name={ICONS.key} color={theme.primary} size={32} />
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>Firmar solo con su llave</Text>
        <Text style={[styles.text, { color: theme.mutedForeground }]}>
          {`Si no puede trazar, firme solo con su llave. El acta lo dirá y mostrará su nombre: ${name}.`}
        </Text>
      </View>
      <EntryFooter>
        <Button title="Firmar con mi llave" disabled={busy} onPress={onSign} />
        <Button title="Volver a trazar" kind="plain" onPress={onTrace} />
      </EntryFooter>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  top: { paddingHorizontal: 20 },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 12 },
  badge: { width: 64, height: 64, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 26, lineHeight: 32, fontFamily: fonts.semibold, textAlign: "center", marginTop: 8 },
  text: { fontSize: 16, lineHeight: 22, fontFamily: fonts.regular, textAlign: "center" },
});
