import { authenticateAsync } from "expo-local-authentication";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "../../hooks/use-session";
import { arcFill } from "../../lib/arc";
import { Icon, ICONS } from "../../lib/components/Icon";
import { bandLine, type Day, dayPlan, durationLabel } from "../../lib/day";
import { fonts, useTheme } from "../../lib/tokens";
import type { HomeCompany } from "../../types/worker";
import { HoursArc } from "./hours-arc";
import { LogoChip } from "./logo-chip";

/** The hours show for this long after the person confirmed it is them: anyone may be holding the phone later. */
export const HOURS_VISIBLE_MS = 30 * 60_000;

/** «3:10»: hours and minutes, as a clock. */
function clockLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, "0")}`;
}

function Hours({ day, now }: { day: Day; now: Date }) {
  const theme = useTheme();
  const verifiedAt = useSession((state) => state.verifiedAt);
  const markVerified = useSession((state) => state.markVerified);
  const visible = verifiedAt !== null && Date.now() - verifiedAt < HOURS_VISIBLE_MS;
  const plan = dayPlan(day, now);

  async function reveal() {
    const result = await authenticateAsync({ promptMessage: "Confirme que es usted para ver sus horas" });
    if (result.success) markVerified();
  }

  if (!visible) {
    return (
      <HoursArc fill={{ worked: 0, pause: null }} label="Sus horas, ocultas" color={theme.onBand}>
        {/* Inside the h, where the hours go: a lock and a short word that fit between its legs. */}
        <Pressable accessibilityRole="button" accessibilityLabel="Ver mis horas" onPress={() => void reveal()} hitSlop={8} style={styles.reveal}>
          <Icon name={ICONS.lock} color={theme.onBand} size={24} />
          <Text style={[styles.revealText, { color: theme.onBand }]}>Ver horas</Text>
        </Pressable>
      </HoursArc>
    );
  }

  const of = plan.state === "finished" ? "trabajadas" : plan.planned === null ? "hoy" : `de ${durationLabel(plan.planned)}`;
  const worked = clockLabel(plan.worked);
  return (
    <HoursArc fill={arcFill(day, now)} label={`${durationLabel(plan.worked)} ${of}`} color={theme.onBand}>
      <Text style={[styles.worked, { color: theme.onBand }]}>{worked}</Text>
      <Text style={[styles.of, { color: theme.onBand }]}>{of}</Text>
    </HoursArc>
  );
}

interface DayBandProps {
  company: HomeCompany;
  /** «Lunes 7 dic» and the center, top right. */
  date: string;
  place: string;
  day: Day | null;
  now: Date;
  /** Marks kept in the phone without signal. */
  waiting: number;
}

/** The top of Hoy in the company's color: its logo, the date, and the hours on the h of Humetría. Seen from afar. */
export function DayBand({ company, date, place, day, now, waiting }: DayBandProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const started = day !== null && day.marks.length > 0;

  return (
    <View style={[styles.band, { backgroundColor: theme.band, paddingTop: insets.top + 12 }]}>
      <View style={styles.top}>
        <LogoChip company={company} tint={theme.band} onTint={theme.onBand} />
        <Text style={[styles.date, { color: theme.onBand }]}>
          {date}
          {"\n"}
          {place}
        </Text>
      </View>
      {day !== null && started ? <Hours day={day} now={now} /> : null}
      {day !== null ? <Text style={[styles.line, { color: theme.onBand }, started ? null : styles.lineAlone]}>{bandLine(day, now)}</Text> : null}
      {waiting > 0 ? (
        <View style={[styles.offline, { backgroundColor: theme.warning }]}>
          <Icon name={ICONS.offline} color={theme.warningForeground} size={14} />
          <Text style={[styles.offlineText, { color: theme.warningForeground }]}>
            {waiting === 1 ? "Sin señal: la marca se envía sola" : `Sin señal: ${String(waiting)} marcas se envían solas`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { paddingHorizontal: 20, paddingBottom: 22, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, gap: 8 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  date: { fontSize: 14, lineHeight: 18, textAlign: "right", opacity: 0.85, fontFamily: fonts.regular, flexShrink: 1 },
  worked: { fontSize: 43, lineHeight: 48, fontFamily: fonts.semibold, fontVariant: ["tabular-nums"] },
  of: { fontSize: 14, fontFamily: fonts.regular, opacity: 0.85 },
  reveal: { minHeight: 44, width: 96, alignItems: "center", justifyContent: "center", gap: 4 },
  revealText: { fontSize: 14, fontFamily: fonts.semibold },
  line: { fontSize: 17, fontFamily: fonts.medium, textAlign: "center" },
  lineAlone: { marginTop: 28, marginBottom: 12 },
  offline: { flexDirection: "row", alignSelf: "center", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
  offlineText: { fontSize: 14, fontFamily: fonts.medium },
});
