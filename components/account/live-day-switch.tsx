import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { Toggle } from "../../lib/components/Toggle";
import { liveDayChoice, setLiveDay } from "../../lib/live-day";
import { fonts, MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";

/** The day on the locked screen and the island (iOS) or in an ongoing notification (Android): off until the person turns it on. */
export function LiveDaySwitch() {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [on, setOn] = useState(false);
  const title = Platform.OS === "android" ? "Mi jornada en una notificación fija" : "Mi jornada en la pantalla bloqueada";

  useEffect(() => {
    void liveDayChoice().then((choice) => {
      setOn(choice === "on");
    });
  }, []);

  async function change(value: boolean) {
    setOn(value);
    await setLiveDay(value);
    // Inicio puts the day on (or takes it away) as it reloads.
    void queryClient.invalidateQueries({ queryKey: ["home"] });
  }

  return (
    <View style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}>
      <View style={styles.text}>
        <Text style={[styles.title, { color: theme.foreground }]}>{title}</Text>
        <Text style={[styles.note, { color: theme.mutedForeground }]}>Su tiempo y su siguiente paso mientras trabaja, sin abrir la app.</Text>
      </View>
      <Toggle label={title} value={on} onChange={(value) => void change(value)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH_TARGET + 12, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  text: { flex: 1, gap: 4 },
  title: { fontSize: 17, fontFamily: fonts.regular },
  note: { fontSize: 14, fontFamily: fonts.regular, lineHeight: 20 },
});
