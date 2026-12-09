import { Pressable, StyleSheet, Text, View } from "react-native";

import { addMonths, dayName, monthGrid, monthTitle, type DateRange } from "../../lib/calendar";
import { Icon, ICONS } from "../../lib/components/Icon";
import { fonts, MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";

interface MonthCalendarProps {
  month: string;
  range: DateRange;
  holidays: readonly string[];
  today: string;
  /** The days of the requests that wait or were approved: outlined, so the person does not ask them twice. */
  asked?: readonly { startsOn: string; endsOn: string }[];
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
  const taken = (props.asked ?? []).some((span) => date >= span.startsOn && date <= span.endsOn);
  const color = edge ? theme.onAcc : inside ? theme.onSoft : past || column >= 5 || holiday ? theme.ink2 : theme.ink;
  const label = `${dayName(date)}${holiday ? ", festivo" : ""}${taken ? ", ya pedido" : ""}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: past, selected: edge || inside }}
      disabled={past}
      onPress={() => {
        onPick(date);
      }}
      style={[
        styles.day,
        edge ? { backgroundColor: theme.acc } : inside ? { backgroundColor: theme.soft, borderRadius: 6 } : null,
        taken && !edge && !inside ? { borderWidth: 1.5, borderColor: theme.line, borderRadius: 10 } : null,
        past ? styles.past : null,
      ]}
    >
      <Text style={[styles.number, { color, fontFamily: edge || inside ? fonts.semibold : fonts.medium }]}>{date.slice(8).replace(/^0/, "")}</Text>
      {holiday ? <View style={[styles.dot, { backgroundColor: theme.warnLine }]} /> : null}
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
      <View style={styles.legend} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.warnLine }]} />
          <Text style={[styles.legendText, { color: theme.ink2 }]}>Festivo de su empresa, no cuenta</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendBox, { backgroundColor: theme.soft }]} />
          <Text style={[styles.legendText, { color: theme.ink2 }]}>Lo que pide</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendBox, { borderWidth: 1.5, borderColor: theme.line }]} />
          <Text style={[styles.legendText, { color: theme.ink2 }]}>Ya pedidos</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  calendar: { gap: 4 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  arrows: { flexDirection: "row" },
  arrow: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" },
  week: { flexDirection: "row" },
  letter: { flex: 1, textAlign: "center", fontSize: 12, lineHeight: 16, fontWeight: "500" },
  day: { flex: 1, height: MIN_TOUCH_TARGET, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  number: { fontSize: 16, lineHeight: 20, fontVariant: ["tabular-nums"] },
  dot: { position: "absolute", bottom: 3, width: 6, height: 6, borderRadius: 3 },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 4, marginTop: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendBox: { width: 14, height: 10, borderRadius: 3 },
  legendText: { fontSize: 13, lineHeight: 18 },
  past: { opacity: 0.4 },
});
