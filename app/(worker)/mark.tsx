import { Pressable, StyleSheet, Text, View } from "react-native";

import { useToday } from "../../hooks/use-today";
import {
  ALLOWED_MARKS,
  ATTENDANCE_LABELS,
  MARK_LABELS,
  MARK_ORDER,
} from "../../lib/attendance";

export default function Mark() {
  const { attendance } = useToday();
  const allowed = ALLOWED_MARKS[attendance];

  return (
    <View style={styles.container}>
      <Text style={styles.status}>{ATTENDANCE_LABELS[attendance]}</Text>
      {MARK_ORDER.map((mark) => {
        const enabled = allowed.includes(mark);
        return (
          // TODO: onPress → offline queue (MMKV) + sync when network returns.
          <Pressable
            key={mark}
            accessibilityRole="button"
            accessibilityState={{ disabled: !enabled }}
            disabled={!enabled}
            style={[styles.button, !enabled && styles.disabled]}
          >
            <Text style={styles.buttonText}>{MARK_LABELS[mark]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24, gap: 12 },
  status: { fontSize: 20, fontWeight: "600", marginBottom: 12 },
  button: {
    paddingVertical: 18,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: "#1D4ED8",
  },
  disabled: { backgroundColor: "#C7CDD8" },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "600" },
});
