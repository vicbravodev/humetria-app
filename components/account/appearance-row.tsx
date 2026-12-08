import { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { chooseLook, type Look, LOOK_NAMES, savedLook } from "../../lib/appearance";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListRow } from "../../lib/components/ListGroup";
import { Tile } from "../../lib/components/Tile";
import { fonts, useTheme } from "../../lib/tokens";

const LOOKS: readonly Look[] = ["auto", "light", "dark"];

/** «Apariencia»: Automática follows the phone; Clara or Oscura keep it so in this app only. */
export function AppearanceRow({ first = false }: { first?: boolean }) {
  const theme = useTheme();
  const [look, setLook] = useState<Look>("auto");

  useEffect(() => {
    void savedLook().then(setLook);
  }, []);

  function ask() {
    Alert.alert("Apariencia", undefined, [
      ...LOOKS.map((option) => ({
        text: LOOK_NAMES[option],
        onPress: () => {
          setLook(option);
          void chooseLook(option);
        },
      })),
      { text: "Cancelar", style: "cancel" as const },
    ]);
  }

  return (
    <ListRow
      first={first}
      title="Apariencia"
      accessibilityLabel={`Apariencia: ${LOOK_NAMES[look]}`}
      leading={<Tile icon={ICONS.appearance} />}
      trailing={
        <View style={styles.trailing}>
          <Text style={[styles.value, { color: theme.mutedForeground }]}>{LOOK_NAMES[look]}</Text>
          <Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />
        </View>
      }
      onPress={ask}
    />
  );
}

const styles = StyleSheet.create({
  trailing: { flexDirection: "row", alignItems: "center", gap: 6 },
  value: { fontSize: 17, fontFamily: fonts.regular },
});
