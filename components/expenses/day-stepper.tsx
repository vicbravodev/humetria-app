import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { addDays, dayName } from "../../lib/calendar";
import { Icon, ICONS } from "../../lib/components/Icon";
import { MIN_TOUCH_TARGET, spacing, useTheme } from "../../lib/tokens";
import { dateSpan } from "../../lib/vacation-words";

interface DayStepperProps {
  label: string;
  value: string;
  /** The last day that can be picked (today): an expense is never in the future. */
  max: string;
  onChange: (date: string) => void;
  error?: string | undefined;
}

/** A day, a step back or ahead at a time, filled like a field: expenses are mostly of the last days. */
export function DayStepper({ label, value, max, onChange, error }: DayStepperProps) {
  const theme = useTheme();
  const android = Platform.OS === "android";
  const last = value >= max;
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.mutedForeground }]}>{label}</Text>
      <View testID="expense-day" style={[styles.box, { backgroundColor: theme.container, borderRadius: android ? 16 : 14 }, error === undefined ? null : { borderWidth: 1, borderColor: theme.danger }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Día anterior" hitSlop={4} style={styles.arrow} onPress={() => {
          onChange(addDays(value, -1));
        }}>
          <Icon name={ICONS.back} color={theme.primary} />
        </Pressable>
        <Text accessibilityLabel={dayName(value)} style={[styles.value, { color: theme.foreground }]}>{dateSpan(value, value)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Día siguiente"
          accessibilityState={{ disabled: last }}
          disabled={last}
          hitSlop={4}
          style={[styles.arrow, last ? styles.off : null]}
          onPress={() => {
            onChange(addDays(value, 1));
          }}
        >
          <Icon name={ICONS.chevron} color={theme.primary} />
        </Pressable>
      </View>
      {error === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: "500", marginHorizontal: spacing.md },
  box: { minHeight: 48, flexDirection: "row", alignItems: "center" },
  arrow: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" },
  value: { flex: 1, textAlign: "center", fontSize: 17, fontWeight: "400" },
  off: { opacity: 0.4 },
  error: { fontSize: 14, fontWeight: "400", marginHorizontal: spacing.md },
});
