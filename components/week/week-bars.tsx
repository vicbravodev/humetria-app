import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { mix } from "../../lib/brand";
import { dayLine, type Week, type WeekDay } from "../../lib/week";
import { type DayClock, dayDetail, dayShortfall, daySegments, openMinutes, weekScale } from "../../lib/week-bars";
import { shortDay } from "../../lib/week-words";
import { fonts, useTheme } from "../../lib/tokens";

function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, "0")}`;
}

/** The hours past the agreed ones: the company's color, darker, so they read apart from the rest. */
function extraColor(primary: string): string {
  return mix(primary.toLowerCase(), "#000000", 0.45);
}

function share(minutes: number, scale: number): `${string}%` {
  return `${String((minutes / scale) * 100)}%`;
}

/**
 * The day against its agreed hours (the line): filled what was worked, dashed amber what is missing, darker what went
 * past. No clock: when it was worked is in the words above it.
 */
function Bar({ day, scale, now }: { day: WeekDay; scale: number; now: DayClock }) {
  const theme = useTheme();
  const open = openMinutes(day, now);
  const worked = day.workedMinutes + open;
  const agreed = day.scheduledMinutes;
  const short = dayShortfall(day);
  const withinAgreed = agreed === 0 ? 0 : Math.min(worked, agreed);
  const past = agreed === 0 ? worked : Math.max(0, worked - agreed);
  return (
    <View style={styles.barBox}>
      <View style={[styles.track, { backgroundColor: theme.container }]}>
        <View style={[styles.piece, { left: 0, width: share(withinAgreed, scale), backgroundColor: theme.primary, opacity: open > 0 ? 0.55 : 1 }]} />
        {past > 0 ? <View style={[styles.piece, { left: share(withinAgreed, scale), width: share(past, scale), backgroundColor: extraColor(theme.primary) }]} /> : null}
        {short > 0 ? (
          <View style={[styles.piece, styles.missing, { left: share(worked, scale), width: share(short, scale), borderColor: theme.warningForeground, backgroundColor: theme.warning }]} />
        ) : null}
      </View>
      {agreed > 0 ? <View style={[styles.agreed, { left: share(agreed, scale), backgroundColor: theme.foreground }]} /> : null}
    </View>
  );
}

function Legend() {
  const theme = useTheme();
  const items = [
    { label: "Trabajado", style: { backgroundColor: theme.primary } },
    { label: "Falta", style: [styles.missing, { borderColor: theme.warningForeground, backgroundColor: theme.warning }] },
    { label: "Extra", style: { backgroundColor: extraColor(theme.primary) } },
  ];
  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.label} style={styles.legendItem}>
          <View style={[styles.swatch, item.style]} />
          <Text style={[styles.legendText, { color: theme.mutedForeground }]}>{item.label}</Text>
        </View>
      ))}
      <View style={styles.legendItem}>
        <View style={[styles.tick, { backgroundColor: theme.foreground }]} />
        <Text style={[styles.legendText, { color: theme.mutedForeground }]}>Su jornada</Text>
      </View>
    </View>
  );
}

/**
 * The days of the week: the day and its total; its entry and exit, lunch and what it lacks or went past; and a bar of how
 * much, against its agreed hours, on one measure for the whole week. Touch a day to correct it.
 */
export function WeekBars({ week, asked, now }: { week: Week; asked: ReadonlySet<string>; now: DayClock }) {
  const theme = useTheme();
  const scale = weekScale(week.days, now);

  return (
    <View>
      <Legend />
      {week.days.map((day, index) => {
        const marked = daySegments(day).length > 0;
        const detail = marked ? dayDetail(day, now) : dayLine(day);
        const lacking = day.missingEnd || dayShortfall(day) > 0;
        const worked = day.workedMinutes + openMinutes(day, now);
        const total = worked > 0 ? clock(worked) : "";
        return (
          <Pressable
            key={day.date}
            accessibilityRole="button"
            accessibilityLabel={[shortDay(day.date), detail, ...(total === "" ? [] : [`${total} trabajadas`])].join(", ")}
            onPress={() => {
              router.push({ pathname: "/correction", params: { start: week.week.start, date: day.date } });
            }}
            android_ripple={{ color: theme.separator }}
            style={[styles.row, index === 0 ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}
          >
            <View style={styles.head}>
              <Text style={[styles.day, { color: theme.foreground }]}>{shortDay(day.date)}</Text>
              <Text style={[styles.hours, { color: theme.foreground }]}>{total}</Text>
            </View>
            <Text style={[styles.detail, { color: lacking ? theme.warningForeground : theme.mutedForeground }]}>{detail}</Text>
            {asked.has(day.date) ? <Text style={[styles.detail, { color: theme.warningForeground }]}>Corrección pedida</Text> : null}
            {marked ? <Bar day={day} scale={scale} now={now} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 12, gap: 4 },
  head: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 },
  day: { fontSize: 17, fontFamily: fonts.semibold },
  hours: { fontSize: 17, fontFamily: fonts.semibold, fontVariant: ["tabular-nums"] },
  detail: { fontSize: 15, lineHeight: 20, fontFamily: fonts.regular, fontVariant: ["tabular-nums"] },
  barBox: { height: 20, justifyContent: "center", marginTop: 4 },
  track: { height: 12, borderRadius: 6, overflow: "hidden" },
  piece: { position: "absolute", top: 0, bottom: 0 },
  missing: { borderWidth: 1.5, borderStyle: "dashed" },
  agreed: { position: "absolute", top: 2, bottom: 2, width: 2, marginLeft: -1, borderRadius: 1 },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 6, marginBottom: 4 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: { width: 16, height: 10, borderRadius: 3 },
  tick: { width: 2, height: 14, borderRadius: 1 },
  legendText: { fontSize: 13, fontFamily: fonts.regular },
});
