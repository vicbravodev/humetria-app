import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, Pattern, Rect } from "react-native-svg";

import { dayLine, type Week, type WeekDay } from "../../lib/week";
import { type DayClock, dayDetail, dayShortfall, daySegments, openMinutes, weekScale } from "../../lib/week-bars";
import { shortDay } from "../../lib/week-words";
import { fonts, useTheme } from "../../lib/tokens";

function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, "0")}`;
}

function share(minutes: number, scale: number): `${string}%` {
  return `${String((minutes / scale) * 100)}%`;
}

/** The extra hours: the company's color in stripes, apart from the day without turning dark. */
function Stripes({ color, id }: { color: string; id: string }) {
  return (
    <Svg style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id={id} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <Rect width={6} height={6} fill={`${color}66`} />
          <Rect width={3} height={6} fill={color} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * Two bars: the long one is the agreed day, filled with what was worked or dashed amber with what is missing; the short one,
 * apart, holds the extra hours in stripes. No clock: when it was worked is in the words above it.
 */
function Bar({ day, scale, now }: { day: WeekDay; scale: number; now: DayClock }) {
  const theme = useTheme();
  const open = openMinutes(day, now);
  const worked = day.workedMinutes + open;
  const agreed = day.scheduledMinutes > 0 ? day.scheduledMinutes : 0;
  const short = dayShortfall(day);
  const past = Math.max(0, worked - agreed);
  const room = scale - agreed;
  return (
    <View style={styles.bars}>
      {agreed > 0 ? (
        <View style={[styles.track, { flex: agreed, backgroundColor: theme.container }]}>
          <View style={[styles.piece, { left: 0, width: share(Math.min(worked, agreed), agreed), backgroundColor: theme.primary, opacity: open > 0 ? 0.55 : 1 }]} />
          {short > 0 ? (
            <View style={[styles.piece, styles.missing, { left: share(worked, agreed), right: 0, borderColor: theme.warningForeground, backgroundColor: theme.warning }]} />
          ) : null}
        </View>
      ) : null}
      <View style={[styles.track, styles.room, { flex: room, borderColor: theme.border }]}>
        {past > 0 ? (
          <View testID="extra" style={[styles.piece, { left: 0, width: share(Math.min(past, room), room), overflow: "hidden" }]}>
            <Stripes color={theme.primary} id={`extra-${day.date}`} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Legend() {
  const theme = useTheme();
  const items = [
    { label: "Su jornada", style: { backgroundColor: theme.primary } },
    { label: "Falta", style: [styles.missing, { borderColor: theme.warningForeground, backgroundColor: theme.warning }] },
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
        <View style={[styles.swatch, styles.swatchStripes]}>
          <Stripes color={theme.primary} id="extra-key" />
        </View>
        <Text style={[styles.legendText, { color: theme.mutedForeground }]}>Extra</Text>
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
  bars: { flexDirection: "row", gap: 4, marginTop: 8 },
  track: { height: 12, borderRadius: 6, overflow: "hidden" },
  room: { borderWidth: StyleSheet.hairlineWidth * 2 },
  piece: { position: "absolute", top: 0, bottom: 0 },
  missing: { borderWidth: 1.5, borderStyle: "dashed" },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 6, marginBottom: 4 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: { width: 16, height: 10, borderRadius: 3 },
  swatchStripes: { overflow: "hidden" },
  legendText: { fontSize: 13, fontFamily: fonts.regular },
});
