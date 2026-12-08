import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { mix } from "../../lib/brand";
import { dayLine, type Week, type WeekDay } from "../../lib/week";
import { type DayClock, dayDetail, dayGaps, dayShortfall, daySegments, type Axis, openMinutes, weekAxis } from "../../lib/week-bars";
import { shortDay } from "../../lib/week-words";
import { fonts, useTheme } from "../../lib/tokens";

function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, "0")}`;
}

/** The lunch: the company's color, pale and solid, so the hour lines under it do not show through. */
function lunchColor(primary: string, page: string): string {
  return mix(page.toLowerCase(), primary.toLowerCase(), 0.25);
}

/** A stretch still open, drawn short and paler: it has no end yet. */
const OPEN_STUB = 30;

function Piece({ from, to, axis, style }: { from: number; to: number; axis: Axis; style: object }) {
  const span = axis.to - axis.from;
  const left = ((from - axis.from) / span) * 100;
  const width = Math.max(1.5, ((to - from) / span) * 100);
  return <View style={[styles.piece, { left: `${String(left)}%`, width: `${String(width)}%` }, style]} />;
}

/** One day on the week's axis: work solid, the lunch pale, what is missing dashed in amber; a thin line marks each hour. */
function Bar({ day, axis, now }: { day: WeekDay; axis: Axis; now: DayClock }) {
  const theme = useTheme();
  const segments = daySegments(day);
  const last = segments.at(-1)?.to ?? null;
  const short = dayShortfall(day);
  const hours = Array.from({ length: (axis.to - axis.from) / 60 - 1 }, (_, index) => axis.from + (index + 1) * 60);
  return (
    <View style={[styles.track, { backgroundColor: theme.container }]}>
      {segments.map((segment) => (
        <Piece
          key={`work-${String(segment.from)}`}
          from={segment.from}
          to={segment.to ?? segment.from + Math.max(OPEN_STUB, openMinutes(day, now))}
          axis={axis}
          style={{ backgroundColor: theme.primary, opacity: segment.to === null ? 0.55 : 1 }}
        />
      ))}
      {hours.map((hour) => (
        <View key={hour} style={[styles.hour, { left: `${String(((hour - axis.from) / (axis.to - axis.from)) * 100)}%`, backgroundColor: theme.card }]} />
      ))}
      {/* The lunch over the hour lines: one calm stretch, not thin strips where it does not fall on the hour. */}
      {dayGaps(day).map((gap) => (
        <Piece key={`gap-${String(gap.from)}`} from={gap.from} to={gap.to ?? gap.from} axis={axis} style={{ backgroundColor: lunchColor(theme.primary, theme.card) }} />
      ))}
      {last !== null && short > 0 ? (
        <Piece from={last} to={last + short} axis={axis} style={[styles.missing, { borderColor: theme.warningForeground, backgroundColor: theme.warning }]} />
      ) : null}
    </View>
  );
}

function Legend() {
  const theme = useTheme();
  const items = [
    { label: "Trabajo", style: { backgroundColor: theme.primary } },
    { label: "Comida", style: { backgroundColor: lunchColor(theme.primary, theme.card) } },
    { label: "Faltante", style: [styles.missing, { borderColor: theme.warningForeground, backgroundColor: theme.warning }] },
  ];
  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.label} style={styles.legendItem}>
          <View style={[styles.swatch, item.style]} />
          <Text style={[styles.legendText, { color: theme.mutedForeground }]}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * The days of the week, each in two lines and a bar: the day and its total; its entry and exit, lunch and what it lacks; and
 * the bar on one axis of hours for the whole week. Touch a day to correct it.
 */
export function WeekBars({ week, asked, now }: { week: Week; asked: ReadonlySet<string>; now: DayClock }) {
  const theme = useTheme();
  const axis = weekAxis(week.days);
  const span = axis.to - axis.from;

  return (
    <View>
      {/* The key and the scale first, where the first bar is read: not after Sunday, out of sight on a small phone. */}
      <Legend />
      <View style={styles.axis}>
        {axis.ticks.map((tick) => {
          const at = ((tick - axis.from) / span) * 100;
          // The numbers at the ends sit inside the bar, not cut by the edge.
          const edge = at <= 2 ? styles.tickStart : at >= 98 ? styles.tickEnd : null;
          return (
            <Text key={tick} style={[styles.tick, edge, { color: theme.mutedForeground, left: `${String(at)}%` }]}>
              {String(Math.floor(tick / 60) % 24)}
            </Text>
          );
        })}
      </View>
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
            {marked ? <Bar day={day} axis={axis} now={now} /> : null}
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
  track: { height: 14, borderRadius: 7, overflow: "hidden", marginTop: 6 },
  piece: { position: "absolute", top: 0, bottom: 0 },
  missing: { borderWidth: 1.5, borderStyle: "dashed" },
  hour: { position: "absolute", top: 0, bottom: 0, width: 1 },
  axis: { height: 22 },
  tick: { position: "absolute", top: 2, width: 24, marginLeft: -12, textAlign: "center", fontSize: 13, fontFamily: fonts.regular },
  tickStart: { marginLeft: 0, textAlign: "left" },
  tickEnd: { marginLeft: -24, textAlign: "right" },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 16, marginBottom: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: { width: 16, height: 10, borderRadius: 3 },
  legendText: { fontSize: 13, fontFamily: fonts.regular },
});
