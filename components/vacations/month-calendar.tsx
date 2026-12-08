import { Pressable, StyleSheet, Text, View } from "react-native";

import { addMonths, dayName, monthGrid, monthTitle, type DateRange } from "../../lib/calendar";
import { Icon, ICONS } from "../../lib/components/Icon";
import { fonts, MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";

interface MonthCalendarProps {
  month: string;
  range: DateRange;
  holidays: readonly string[];
  today: string;
  onPick: (date: string) => void;
  onMonth: (month: string) => void;
}

const LETTERS = ["L", "M", "M", "J", "V", "S", "D"];

function Day({ date, column, props }: { date: string; column: number; props: MonthCalendarProps }) {
  const theme = useTheme();
  const { range, holidays, today, onPick } = props;
  const past = date < today;
  const edge = date === range.start || date === range.end;
  const inside = range.start !== null && range.end !== null && date > range.start && date < range.end;
  const holiday = holidays.includes(date);
  const color = edge ? theme.primaryForeground : inside ? theme.primary : past || column >= 5 || holiday ? theme.mutedForeground : theme.foreground;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={holiday ? `${dayName(date)}, festivo` : dayName(date)}
      accessibilityState={{ disabled: past, selected: edge || inside }}
      disabled={past}
      onPress={() => {
        onPick(date);
      }}
      style={[styles.day, edge ? { backgroundColor: theme.primary } : inside ? { backgroundColor: theme.accent } : null, past ? styles.past : null]}
    >
      <Text style={[styles.number, { color, fontFamily: edge || inside ? fonts.semibold : fonts.regular }]}>{date.slice(8).replace(/^0/, "")}</Text>
      {holiday ? <View style={[styles.dot, { backgroundColor: theme.warningForeground }]} /> : null}
    </Pressable>
  );
}

/** A month to pick the first and the last day: weeks from Monday, holidays dotted, past days closed. */
export function MonthCalendar(props: MonthCalendarProps) {
  const theme = useTheme();
  const { month, today, onMonth } = props;
  const first = month <= today.slice(0, 7);

  return (
    <View style={styles.calendar}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: theme.foreground }]}>{monthTitle(month)}</Text>
        <View style={styles.arrows}>
          <Pressable accessibilityRole="button" accessibilityLabel="Mes anterior" accessibilityState={{ disabled: first }} disabled={first} style={[styles.arrow, first ? styles.past : null]} onPress={() => {
            onMonth(addMonths(month, -1));
          }}>
            <Icon name={ICONS.back} color={theme.primary} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Mes siguiente" style={styles.arrow} onPress={() => {
            onMonth(addMonths(month, 1));
          }}>
            <Icon name={ICONS.chevron} color={theme.primary} />
          </Pressable>
        </View>
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants">
        {LETTERS.map((letter, index) => (
          <Text key={`${letter}-${String(index)}`} style={[styles.letter, { color: theme.mutedForeground }]}>{letter}</Text>
        ))}
      </View>
      {monthGrid(month).map((week) => (
        <View key={week.find((date) => date !== null) ?? month} style={styles.week}>
          {week.map((date, column) => (date === null ? <View key={`blank-${String(column)}`} style={styles.day} /> : <Day key={date} date={date} column={column} props={props} />))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  calendar: { gap: 4 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 17, fontFamily: fonts.semibold },
  arrows: { flexDirection: "row" },
  arrow: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" },
  week: { flexDirection: "row" },
  letter: { flex: 1, textAlign: "center", fontSize: 13, fontFamily: fonts.semibold },
  day: { flex: 1, height: MIN_TOUCH_TARGET, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  number: { fontSize: 16 },
  dot: { position: "absolute", bottom: 5, width: 4, height: 4, borderRadius: 999 },
  past: { opacity: 0.4 },
});
