import { router } from "expo-router";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { Icon, ICONS } from "../../lib/components/Icon";
import type { DaySummary } from "../../lib/day-summary";
import { figures, fonts, radius, type, useTheme } from "../../lib/tokens";

/** The ruler of the day: work in the company's color, the lunch paler, a mark where «ahora» is. No axis: only the hours that matter. */
function Ruler({ summary }: { summary: DaySummary }) {
  const theme = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${summary.head}. ${summary.sub}`} style={styles.rulerBox}>
      <View style={[styles.ruler, { backgroundColor: theme.fill }]}>
        {summary.segments.map((part, index) => (
          <View
            key={String(index)}
            style={[
              styles.segment,
              { left: `${String(part.from * 100)}%`, width: `${String(Math.max(0, part.to - part.from) * 100)}%`, backgroundColor: theme.acc },
              part.kind === "lunch" ? styles.lunch : null,
            ]}
          />
        ))}
        {summary.now === null ? null : <View style={[styles.now, { left: `${String(summary.now * 100)}%`, backgroundColor: theme.ink }]} />}
      </View>
      <View style={styles.ends}>
        <Text style={[styles.end, { color: theme.ink2 }]}>{summary.left ?? ""}</Text>
        {summary.now === null ? null : <Text style={[styles.end, { color: theme.ink }]}>ahora</Text>}
        <Text style={[styles.end, { color: theme.ink2 }]}>{summary.right ?? ""}</Text>
      </View>
    </View>
  );
}

/** «Su día»: when the person leaves (the one thing they want to know), its ruler, and the week so far. */
export function DaySummaryCard({ summary, week }: { summary: DaySummary; week: string | null }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card }]}>
      <Text style={[styles.head, { color: theme.ink }]}>{summary.head}</Text>
      <Text style={[styles.sub, { color: theme.ink2 }]}>{summary.sub}</Text>
      {summary.left === null && summary.segments.length === 0 ? null : <Ruler summary={summary} />}
      {summary.weekRow && week !== null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Esta semana, ${week}`}
          onPress={() => {
            router.navigate("/week");
          }}
          android_ripple={{ color: theme.line }}
          style={[styles.week, { borderTopColor: theme.line }]}
        >
          <Text style={[type.subhead, { color: theme.ink }]}>Esta semana</Text>
          <View style={styles.weekRight}>
            <Text style={[figures.column, { color: theme.ink2 }]}>{week}</Text>
            <Icon name={ICONS.chevron} color={theme.ink3} size={14} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderRadius: radius.card },
  head: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  sub: { fontSize: Platform.OS === "android" ? 14 : 14, lineHeight: 19, marginTop: 2 },
  rulerBox: { marginTop: 12 },
  ruler: { height: 14, borderRadius: 7 },
  segment: { position: "absolute", top: 0, bottom: 0, borderRadius: 6 },
  lunch: { opacity: 0.35 },
  now: { position: "absolute", top: -6, bottom: -6, width: 3, marginLeft: -1.5, borderRadius: 2 },
  ends: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  end: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 16, fontVariant: ["tabular-nums"] },
  week: { marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  weekRight: { flexDirection: "row", alignItems: "center", gap: 6 },
});
