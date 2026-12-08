import { StyleSheet, Text, View } from "react-native";

import { useToday } from "../../hooks/use-today";
import {
  ALLOWED_MARKS,
  ATTENDANCE_LABELS,
  MARK_LABELS,
  MARK_ORDER,
} from "../../lib/attendance";
import { PrimaryButton } from "../../lib/components/PrimaryButton";
import { fonts, spacing, useTheme } from "../../lib/tokens";

export default function Mark() {
  const { attendance } = useToday();
  const theme = useTheme();
  const allowed = ALLOWED_MARKS[attendance];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Text style={[styles.status, { color: theme.foreground }]}>
        {ATTENDANCE_LABELS[attendance]}
      </Text>
      {MARK_ORDER.map((mark) => (
        // TODO: onPress → offline queue (MMKV) + sync when network returns.
        <PrimaryButton
          key={mark}
          title={MARK_LABELS[mark]}
          disabled={!allowed.includes(mark)}
          onPress={() => undefined}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: spacing.lg, gap: spacing.sm },
  status: { fontSize: 20, fontFamily: fonts.semibold, marginBottom: spacing.md },
});
