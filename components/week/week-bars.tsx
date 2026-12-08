import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { dayLine, type Week, type WeekDay } from "../../lib/week";
import { daySegments, type Axis, weekAxis } from "../../lib/week-bars";
import { shortDay } from "../../lib/week-words";
import { fonts, useTheme } from "../../lib/tokens";

function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, "0")}`;
}

function Bars({ day, axis }: { day: WeekDay; axis: Axis }) {
  const theme = useTheme();
  const span = axis.to - axis.from;
  return (
    <View style={[styles.track, { backgroundColor: theme.separator }]}>
      {daySegments(day).map((segment) => {
        const left = ((segment.from - axis.from) / span) * 100;
        const right = (((segment.to ?? axis.to) - axis.from) / span) * 100;
        return (
          <View
            key={segment.from}
            style={[styles.bar, { left: `${String(left)}%`, width: `${String(Math.max(1, right - left))}%`, backgroundColor: theme.primary, opacity: segment.to === null ? 0.5 : 1 }]}
          />
        );
      })}
    </View>
  );
}

/** The days of the week on one axis of hours: each stretch worked a bar, the lunch the gap between them. Touch a day to correct it. */
export function WeekBars({ week, asked }: { week: Week; asked: ReadonlySet<string> }) {
  const theme = useTheme();
  const axis = weekAxis(week.days);
  const span = axis.to - axis.from;

  return (
    <View>
      {week.days.map((day, index) => {
        const line = dayLine(day);
        const bars = daySegments(day).length > 0;
        return (
          <Pressable
            key={day.date}
            accessibilityRole="button"
            accessibilityLabel={`${shortDay(day.date)}, ${line}`}
            onPress={() => {
              router.push({ pathname: "/correction", params: { start: week.week.start, date: day.date } });
            }}
            android_ripple={{ color: theme.separator }}
            style={[styles.row, index === 0 ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}
          >
            <View style={styles.name}>
              <Text style={[styles.day, { color: theme.foreground }]}>{shortDay(day.date)}</Text>
              {asked.has(day.date) ? <Text style={[styles.note, { color: theme.warningForeground }]}>corrección pedida</Text> : null}
            </View>
            {bars ? <Bars day={day} axis={axis} /> : <Text style={[styles.empty, { color: theme.mutedForeground }]}>{line}</Text>}
            <Text style={[styles.hours, { color: theme.foreground }]}>{day.workedMinutes > 0 ? clock(day.workedMinutes) : ""}</Text>
          </Pressable>
        );
      })}
      <View style={styles.axisRow}>
        <View style={styles.name} />
        <View style={styles.axis}>
          {axis.ticks.map((tick) => (
            <Text key={tick} style={[styles.tick, { color: theme.mutedForeground, left: `${String(((tick - axis.from) / span) * 100)}%` }]}>
              {String(Math.floor(tick / 60))}
            </Text>
          ))}
        </View>
        <View style={styles.hoursSpace} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 6 },
  name: { width: 64 },
  day: { fontSize: 17, fontFamily: fonts.regular },
  note: { fontSize: 13, fontFamily: fonts.regular },
  track: { flex: 1, height: 8, borderRadius: 4 },
  bar: { position: "absolute", top: 0, bottom: 0, borderRadius: 4 },
  empty: { flex: 1, fontSize: 15, fontFamily: fonts.regular },
  hours: { width: 48, textAlign: "right", fontSize: 17, fontFamily: fonts.semibold, fontVariant: ["tabular-nums"] },
  axisRow: { flexDirection: "row", gap: 12, height: 22 },
  axis: { flex: 1 },
  tick: { position: "absolute", top: 4, fontSize: 13, fontFamily: fonts.regular, transform: [{ translateX: -6 }] },
  hoursSpace: { width: 48 },
});
