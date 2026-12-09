import { authenticateAsync } from "expo-local-authentication";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "../../hooks/use-session";
import { arcFill } from "../../lib/arc";
import { Icon, ICONS } from "../../lib/components/Icon";
import { RollingClock } from "../../lib/components/RollingClock";
import { bandLine, clock, type Day, dayPlan, durationLabel } from "../../lib/day";
import { enterRow } from "../../lib/motion";
import { figures, fonts, type, useTheme } from "../../lib/tokens";
import type { HomeCompany } from "../../types/worker";
import { HoursArc } from "./hours-arc";
import { LogoChip } from "./logo-chip";

/** The hours show for this long after the person confirmed it is them: anyone may be holding the phone later. */
export const HOURS_VISIBLE_MS = 30 * 60_000;

/** «3:10»: hours and minutes, as a clock. */
function clockLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Whether the hours of the day may show now: confirmed it is the person less than 30 minutes ago. */
export function useHoursVisible(): boolean {
  const verifiedAt = useSession((state) => state.verifiedAt);
  return verifiedAt !== null && Date.now() - verifiedAt < HOURS_VISIBLE_MS;
}

function plusMinutes(time: string, minutes: number): string {
  const [hours, mins] = time.split(":").map((part) => Number.parseInt(part, 10));
  const total = (hours ?? 0) * 60 + (mins ?? 0) + minutes;
  return `${String(Math.floor(total / 60) % 24)}:${String(total % 60).padStart(2, "0")}`;
}

/** Before the entry: the hours agreed for today and, where RH set them, from when to when and the lunch. */
function Planned({ day, lunchMinutes }: { day: Day; lunchMinutes: number | null }) {
  const theme = useTheme();
  const schedule = day.schedule;
  if (schedule === null) return null;
  const hours = schedule.minutes % 60 === 0 ? `${String(schedule.minutes / 60)} horas` : durationLabel(schedule.minutes);
  const start = schedule.start?.replace(/^0(\d)/, "$1") ?? null;
  const lines = [
    ...(start === null ? [] : [`de ${start} a ${plusMinutes(start, schedule.minutes + (lunchMinutes ?? 0))}`]),
    ...(lunchMinutes === null || lunchMinutes === 0 ? [] : [`con ${durationLabel(lunchMinutes)} de comida`]),
  ];
  return (
    <View style={styles.right}>
      <Text style={[figures.big, { color: theme.onBand }]}>{hours}</Text>
      {lines.length > 0 ? <Text style={[styles.planned, { color: theme.onBand }]}>{lines.join("\n")}</Text> : null}
    </View>
  );
}

/** The hours, hidden until the person confirms it is them: a pill on the band and what it does. */
function Hidden() {
  const theme = useTheme();
  const markVerified = useSession((state) => state.markVerified);
  async function reveal() {
    const result = await authenticateAsync({ promptMessage: "Confirme que es usted para ver sus horas" });
    if (result.success) markVerified();
  }
  return (
    <View style={styles.right}>
      <Pressable accessibilityRole="button" onPress={() => void reveal()} style={[styles.reveal, { backgroundColor: theme.bandTrack }]}>
        <Icon name={ICONS.eye} color={theme.onBand} size={20} />
        <Text style={[styles.revealText, { color: theme.onBand }]}>Ver mis horas</Text>
      </Pressable>
      <Text style={[styles.revealNote, { color: theme.onBand }]}>Se muestran 30 min tras confirmar que es usted</Text>
    </View>
  );
}

function Hours({ day, now }: { day: Day; now: Date }) {
  const theme = useTheme();
  const plan = dayPlan(day, now);
  const last = day.marks.at(-1);
  if (plan.state === "on_break" && last !== undefined) {
    const away = Math.max(0, Math.floor((now.getTime() - Date.parse(last.at)) / 60_000));
    return (
      <Animated.View entering={enterRow(0)} style={styles.right}>
        <RollingClock text={clockLabel(away)} style={[styles.clock, { color: theme.onBand }]} />
        <Text style={[styles.of, { color: theme.onBand }]}>de comida</Text>
      </Animated.View>
    );
  }
  const of = plan.state === "finished" || plan.planned === null ? "trabajadas" : `trabajadas de ${durationLabel(plan.planned)}`;
  return (
    <Animated.View entering={enterRow(0)} style={styles.right}>
      <RollingClock text={clockLabel(plan.worked)} style={[styles.clock, { color: theme.onBand }]} />
      <Text style={[styles.of, { color: theme.onBand }]}>{of}</Text>
    </Animated.View>
  );
}

/** The line under the h: what is happening and since when; the finished day with its check and its total. */
function Status({ day, now, visible }: { day: Day; now: Date; visible: boolean }) {
  const theme = useTheme();
  const plan = dayPlan(day, now);
  const finished = plan.state === "finished";
  const last = day.marks.at(-1);
  // With the hours hidden, the total hides too: the exit time says it already.
  const total = visible ? durationLabel(plan.worked) : `salió a las ${clock(last?.time ?? "")}`;
  // «Completa» only once the agreed hours are in (canvas); a day that ended short just «terminó».
  // Without an agreed day (no schedule, or one of 0 min) there is nothing to complete: it only ended.
  const met = day.schedule !== null && day.schedule.minutes > 0 && plan.worked >= day.schedule.minutes;
  const line = finished ? `Jornada ${met ? "completa" : "terminada"} · ${total}` : plan.state === "not_started" ? "Aún no marca su entrada" : bandLine(day, now);
  return (
    <View style={styles.status}>
      {finished ? (
        <View style={[styles.check, { backgroundColor: theme.onBand }]}>
          <Icon name={ICONS.done} color={theme.band} size={13} />
        </View>
      ) : (
        <View style={[styles.dot, { backgroundColor: theme.onBand }, plan.state === "not_started" ? styles.faint : null]} />
      )}
      <Text style={[styles.statusText, { color: theme.onBand }]}>{line}</Text>
    </View>
  );
}

interface DayBandProps {
  company: HomeCompany;
  /** «Miércoles 9 dic» and the center, top right. */
  date: string;
  place: string;
  day: Day | null;
  now: Date;
  lunchMinutes: number | null;
}

/** The top of Hoy in the company's color: its chip, the date, the h of Humetría filling with the hours, and how the day goes. */
export function DayBand({ company, date, place, day, now, lunchMinutes }: DayBandProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const visible = useHoursVisible();
  const started = day !== null && day.marks.length > 0;
  const plan = day === null ? null : dayPlan(day, now);
  const fill = day === null || !started || !visible ? { worked: 0, pause: null } : arcFill(day, now);
  const label = !started ? "Su jornada aún no empieza" : !visible ? "Sus horas, ocultas" : `${durationLabel(plan?.worked ?? 0)} trabajadas`;

  return (
    <View style={[styles.band, { backgroundColor: theme.band, paddingTop: insets.top + 12 }]}>
      <View style={styles.top}>
        <LogoChip company={company} />
        <Text style={[styles.date, { color: theme.onBand }]}>
          {date}
          {"\n"}
          {place}
        </Text>
      </View>
      {day !== null ? (
        <View style={styles.middle}>
          <HoursArc fill={fill} label={label} color={theme.onBand} track={theme.bandTrack} />
          {!started ? <Planned day={day} lunchMinutes={lunchMinutes} /> : visible ? <Hours day={day} now={now} /> : <Hidden />}
        </View>
      ) : null}
      {day !== null ? <Status day={day} now={now} visible={visible} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { paddingHorizontal: 20, paddingBottom: 58 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  date: { fontSize: 13, lineHeight: 17, textAlign: "right", flexShrink: 1 },
  middle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 18, marginTop: 20 },
  right: { flex: 1, minWidth: 0, alignItems: "flex-end" },
  clock: { fontFamily: fonts.extrabold, fontSize: 76, lineHeight: 80, letterSpacing: -3, fontVariant: ["tabular-nums"] },
  of: { ...type.subhead, fontWeight: "500", marginTop: 2, textAlign: "right" },
  planned: { ...type.subhead, marginTop: 4, textAlign: "right" },
  reveal: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingHorizontal: 14, borderRadius: 22 },
  revealText: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  revealNote: { fontSize: 13, lineHeight: 18, marginTop: 8, opacity: 0.9, textAlign: "right" },
  status: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 18 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  faint: { opacity: 0.5 },
  check: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  statusText: { fontSize: 16, lineHeight: 21, fontWeight: "600", flexShrink: 1 },
});
