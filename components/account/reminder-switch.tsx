import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Toggle } from "../../lib/components/Toggle";
import { remindersOn, setReminders } from "../../lib/reminders";
import { MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";

const TITLE = "Recordatorios de marcaje";

/** The reminders to mark the entry, the return from lunch and the exit: on until the person turns them off. */
export function ReminderSwitch() {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [on, setOn] = useState(true);

  useEffect(() => {
    void remindersOn().then(setOn);
  }, []);

  async function change(value: boolean) {
    setOn(value);
    await setReminders(value);
    // Hoy puts them back as it reloads; turned off, they are already gone.
    if (value) void queryClient.invalidateQueries({ queryKey: ["home"] });
  }

  return (
    <View style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}>
      <View style={styles.text}>
        <Text style={[styles.title, { color: theme.foreground }]}>{TITLE}</Text>
        <Text style={[styles.note, { color: theme.mutedForeground }]}>Un aviso antes de su entrada y su salida, y al terminar su comida.</Text>
      </View>
      <Toggle label={TITLE} value={on} onChange={(value) => void change(value)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH_TARGET + 12, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  text: { flex: 1, gap: 4 },
  title: { fontSize: 17, fontWeight: "400" },
  note: { fontSize: 14, fontWeight: "400", lineHeight: 20 },
});
