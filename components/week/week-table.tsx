import { router } from "expo-router";
import { createContext, useContext, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import Svg, { Path, Rect } from "react-native-svg";

import { durationLabel } from "../../lib/day";
import { growFromLeft } from "../../lib/motion";
import { fonts, radius, useTheme } from "../../lib/tokens";
import type { Week } from "../../lib/week";
import { tableScale, type WeekRow, type WorkRow } from "../../lib/week-table";

const HEADS = ["Entrada", "Comida", "Regreso", "Salida"];
const NAMES = ["entrada", "comida", "regreso", "salida"];
const DAY_WIDTH = 52;
const TOTAL_WIDTH = 54;

/**
 * The table's one text size (`tableScale`) and whether even the normal size does not fit (a narrow phone): only then each
 * text shrinks to its cell.
 */
const Scale = createContext<{ scale: number; tight: boolean }>({ scale: 1, tight: false });

function useScale() {
  return useContext(Scale);
}

/** The day and total columns grow with the table's text, so «mié 10» and «10:12» stay whole. */
function useColumns(): { day: { width: number }; total: { width: number } } {
  const { scale } = useScale();
  return { day: { width: Math.round(DAY_WIDTH * scale) }, total: { width: Math.round(TOTAL_WIDTH * scale) } };
}

/** What the screen reader says for a row: the marks in words, not dashes. */
function rowLabel(row: WorkRow): string {
  const marks = row.cells.flatMap((cell, index) => {
    const name = NAMES[index] ?? "";
    if (cell === "") return [];
    if (cell === "—") return [`sin ${name}`];
    if (cell === "falta") return [`falta la ${name}`];
    return [`${name} ${cell}`];
  });
  const extra = row.extra > 0 ? `, ${durationLabel(row.extra)} extra` : "";
  const more = row.more === null ? "" : `, ${row.more.toLowerCase()}`;
  return `${row.label}, ${marks.join(", ")}${more}, total ${row.total}${extra}${row.asked ? ", corrección pedida" : ""}`;
}

/** The extra, apart from the day: striped in the company's color, its time on a little card. */
function Extra({ minutes }: { minutes: number }) {
  const theme = useTheme();
  const { scale: textScale } = useScale();
  const scale = textScale;
  // Wide enough for «+0:02» on its card, at least, and wider with large text; longer extras grow, up to 70.
  const width = Math.round(Math.min(Math.max(46, 30 + minutes), 70) * scale);
  return (
    <View testID="extra" style={[styles.extra, { width }]}>
      <Svg width={width} height={20} style={StyleSheet.absoluteFill}>
        <Rect width={width} height={20} rx={10} fill={theme.soft} />
        {/* Diagonal stripes drawn as lines (the capsule clips them): a rotated SVG pattern came out as dots on iPhone. */}
        {Array.from({ length: Math.ceil((width + 20) / 7) }, (_, index) => {
          const x = index * 7 - 20;
          return <Path key={String(index)} d={`M${String(x)} 20L${String(x + 20)} 0`} stroke={theme.acc} strokeWidth={3} />;
        })}
      </Svg>
      <Text maxFontSizeMultiplier={textScale} numberOfLines={1} style={[styles.extraText, { color: theme.onSoft, backgroundColor: theme.card }]}>{`+${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, "0")}`}</Text>
    </View>
  );
}

function Cell({ value }: { value: string }) {
  const theme = useTheme();
  const { scale, tight } = useScale();
  if (value === "falta") {
    return (
      <View style={styles.cell}>
        <Text maxFontSizeMultiplier={scale} numberOfLines={1} adjustsFontSizeToFit={tight} style={[styles.falta, { backgroundColor: theme.warnBg, color: theme.warn }]}>falta</Text>
      </View>
    );
  }
  return <Text maxFontSizeMultiplier={scale} numberOfLines={1} adjustsFontSizeToFit={tight} style={[styles.cell, styles.time, { color: value === "—" ? theme.ink3 : theme.ink }]}>{value}</Text>;
}

function Row({ row, start, last, index }: { row: WeekRow; start: string; last: boolean; index: number }) {
  const theme = useTheme();
  const { scale, tight } = useScale();
  const columns = useColumns();
  const under = { paddingLeft: columns.day.width + 4 };
  const line = last ? null : { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line };
  if (row.kind === "rest") {
    return (
      <View accessible accessibilityLabel={`${row.label}, ${row.rest}`} style={[styles.rest, line]}>
        <Text maxFontSizeMultiplier={scale} numberOfLines={1} style={[styles.day, styles.restDay, { minWidth: columns.day.width, color: theme.ink2 }]}>{row.label}</Text>
        <Text maxFontSizeMultiplier={scale} style={[styles.restText, { color: theme.ink3 }]}>{row.rest}</Text>
      </View>
    );
  }
  const warn = row.tone === "miss" || row.tone === "open";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rowLabel(row)}
      accessibilityHint="Abre la corrección de este día"
      onPress={() => {
        router.push({ pathname: "/correction", params: { start, date: row.date } });
      }}
      android_ripple={{ color: theme.line }}
      style={({ pressed }) => [styles.row, line, pressed && Platform.OS === "ios" ? { backgroundColor: theme.fill } : null]}
    >
      <View style={styles.grid}>
        <Text maxFontSizeMultiplier={scale} numberOfLines={1} adjustsFontSizeToFit={tight} style={[styles.day, columns.day, { color: theme.ink }]}>{row.label}</Text>
        {row.cells.map((cell, index) => <Cell key={HEADS[index]} value={cell} />)}
        <Text maxFontSizeMultiplier={scale} numberOfLines={1} adjustsFontSizeToFit={tight} style={[styles.total, columns.total, { color: warn ? theme.warn : theme.ink }]}>{row.total}</Text>
      </View>
      <View style={[styles.barLine, under]}>
        <View style={[styles.track, { backgroundColor: theme.fill }]}>
          <Animated.View entering={growFromLeft(index)} style={[styles.met, styles.fromLeft, { width: `${String(Math.round(row.share * 100))}%`, backgroundColor: theme.acc }]} />
          {row.missing ? (
            <View style={[styles.missing, { left: `${String(Math.round(row.share * 100))}%`, borderColor: theme.warnLine, backgroundColor: theme.warnBg }]} />
          ) : null}
        </View>
        {row.extra > 0 ? <Extra minutes={row.extra} /> : null}
      </View>
      {row.more === null ? null : <Text maxFontSizeMultiplier={scale} style={[styles.more, under, { color: theme.ink2 }]}>{row.more}</Text>}
      {row.asked ? <Text maxFontSizeMultiplier={scale} style={[styles.asked, under, { color: theme.acc }]}>Corrección pedida</Text> : null}
    </Pressable>
  );
}

/** «El talonario»: the days in rows and each mark in its column, as the time card reads. */
export function WeekTable({ week, rows }: { week: Week; rows: readonly WeekRow[] }) {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [widths, setWidths] = useState<Record<string, number>>({});
  const widest = Math.max(0, ...Object.values(widths));
  const measured = Object.keys(widths).length === MEASURED.length;
  const scale = measured ? tableScale(fontScale, width, widest) : 1;
  const tight = measured && width > 0 && !fitsAtOne(width, widest);
  return (
    <Scale.Provider value={{ scale, tight }}>
      <Table week={week} rows={rows} onWidth={setWidth} onLabel={(label, at) => { setWidths((known) => (known[label] === at ? known : { ...known, [label]: at })); }} />
    </Scale.Provider>
  );
}

/** The headings and the widest hour, measured at the normal size: the widest decides how far the table's text can grow. */
const MEASURED = [...HEADS, "00:00"];

function fitsAtOne(width: number, widest: number): boolean {
  return 4 * (widest + 2) + DAY_WIDTH + TOTAL_WIDTH + 20 + 28 <= width;
}

function Table({ week, rows, onWidth, onLabel }: { week: Week; rows: readonly WeekRow[]; onWidth: (width: number) => void; onLabel: (label: string, width: number) => void }) {
  const theme = useTheme();
  const columns = useColumns();
  const { scale, tight } = useScale();
  return (
    <View testID="week-table" onLayout={(event) => { onWidth(event.nativeEvent.layout.width); }} style={[styles.card, { backgroundColor: theme.card, borderRadius: radius.group }]}>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.measure}>
        {MEASURED.map((label) => (
          <Text key={label} testID={`table-measure-${label}`} allowFontScaling={false} onLayout={(event) => { onLabel(label, event.nativeEvent.layout.width); }} style={label === "00:00" ? styles.time : styles.headText}>{label}</Text>
        ))}
      </View>
      <View style={[styles.grid, styles.head]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={columns.day} />
        {HEADS.map((head) => <Text key={head} maxFontSizeMultiplier={scale} numberOfLines={1} adjustsFontSizeToFit={tight} style={[styles.cell, styles.headText, { color: theme.ink2 }]}>{head}</Text>)}
        <Text maxFontSizeMultiplier={scale} style={[styles.headText, styles.totalHead, columns.total, { color: theme.ink2 }]}>Total</Text>
      </View>
      {rows.map((row, index) => <Row key={row.date} row={row} start={week.week.start} last={index === rows.length - 1} index={index} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  fromLeft: { transformOrigin: "left" },
  measure: { position: "absolute", left: 0, top: 0, opacity: 0, alignItems: "flex-start" },
  card: { paddingTop: 12, paddingBottom: 4 },
  head: { paddingHorizontal: 14, paddingBottom: 8 },
  grid: { flexDirection: "row", alignItems: "center", gap: 4 },
  headText: { fontSize: 12, lineHeight: 16, fontWeight: "500", textAlign: "center" },
  totalHead: { width: TOTAL_WIDTH, textAlign: "right" },
  row: { paddingVertical: 7, paddingHorizontal: 14 },
  day: { width: DAY_WIDTH, fontSize: 14, lineHeight: 18, fontWeight: "600" },
  cell: { flex: 1, alignItems: "center", textAlign: "center" },
  time: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, fontVariant: ["tabular-nums"] },
  falta: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: "hidden", fontSize: 12, lineHeight: 16, fontWeight: "600" },
  total: { width: TOTAL_WIDTH, textAlign: "right", fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, fontVariant: ["tabular-nums"] },
  barLine: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 5, paddingLeft: DAY_WIDTH + 4 },
  track: { flex: 1, height: 6, borderRadius: 4 },
  met: { position: "absolute", top: 0, bottom: 0, left: 0, borderRadius: 4 },
  missing: { position: "absolute", top: -1, bottom: -1, right: 0, borderRadius: 4, borderWidth: 1.5, borderStyle: "dashed" },
  extra: { height: 20, borderRadius: 10, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  extraText: { paddingHorizontal: 4, borderRadius: 6, overflow: "hidden", fontFamily: fonts.extrabold, fontSize: 12, lineHeight: 14 },
  more: { marginTop: 4, paddingLeft: DAY_WIDTH + 4, fontSize: 12, lineHeight: 16 },
  asked: { marginTop: 4, paddingLeft: DAY_WIDTH + 4, fontSize: 12, lineHeight: 16, fontWeight: "600" },
  rest: { flexDirection: "row", alignItems: "center", minHeight: 40, paddingHorizontal: 14, gap: 4 },
  // «sáb–dom» is wider than a day's column: the rest row has no columns to keep, so its label takes what it needs.
  restDay: { fontWeight: "500", width: undefined, flexShrink: 0 },
  restText: { flex: 1, fontSize: 14, lineHeight: 18 },
});
