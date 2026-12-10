import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated from "react-native-reanimated";

import { useHome } from "../../hooks/use-home";
import { useSession } from "../../hooks/use-session";
import { useWeek } from "../../hooks/use-week";
import { Badge, type BadgeTone } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { errorMessage } from "../../lib/error-messages";
import { enterFrom } from "../../lib/motion";
import { fonts, useTheme } from "../../lib/tokens";
import { answerWeek, openingWeek, type Week } from "../../lib/week";
import { clockAt } from "../../lib/week-bars";
import { type WeekHead, weekAction, weekHead, weekRows } from "../../lib/week-table";
import { Note } from "../../lib/components/Note";
import { WeekTable } from "./week-table";
import { answeredLine, BLOCKED, REQUEST_STATUS, requestLine, WEEK_REFUSALS } from "../../lib/week-words";
import type { WorkerSession } from "../../types/worker";

/** Where the week's days are counted, as the rest of the app shows them. */
const DISPLAY_ZONE = "America/Mexico_City";

/** ‹ the dates and what the week waits for › : any week can be walked through. */
function Stepper({ week, head, onGo }: { week: Week; head: WeekHead; onGo: (start: string) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.nav}>
      <Pressable accessibilityRole="button" accessibilityLabel="Semana anterior" onPress={() => { onGo(week.previous); }} style={[styles.round, { backgroundColor: theme.fill }]}>
        <Icon name={ICONS.back} color={theme.ink} size={18} />
      </Pressable>
      <View style={styles.rangeBox}>
        <Text style={[styles.range, { color: theme.ink }]}>{head.range}</Text>
        <Text style={[styles.state, { color: head.warn ? theme.warn : theme.ink2 }]}>{head.status}</Text>
      </View>
      {week.next !== null ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Semana siguiente" onPress={() => { if (week.next !== null) onGo(week.next); }} style={[styles.round, { backgroundColor: theme.fill }]}>
          <Icon name={ICONS.chevron} color={theme.ink} size={18} />
        </Pressable>
      ) : <View style={styles.round} />}
    </View>
  );
}

function Summary({ head }: { head: WeekHead }) {
  const theme = useTheme();
  return (
    <View style={styles.summary}>
      <View>
        <Text style={[styles.worked, { color: theme.ink }]}>{head.worked}</Text>
        <Text style={[styles.of, { color: theme.ink2 }]}>{head.planned === null ? "Toque un día para corregirlo" : `${head.planned} · toque un día para corregirlo`}</Text>
      </View>
      <View style={styles.summaryRight}>
        {head.missing === null ? null : <Text style={[styles.missing, { color: theme.warn }]}>{head.missing}</Text>}
        {head.extra === null ? null : <Text style={[styles.extra, { color: theme.acc }]}>{head.extra}</Text>}
      </View>
    </View>
  );
}

/** «Vacaciones», top right: in iPhone's gray capsule, Material 3's tonal button on Android. */
function VacationsButton() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const { data } = useHome(session);
  if (data?.sections.find((item) => item.key === "vacations") === undefined) return null;
  const android = Platform.OS === "android";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => { router.push("/vacations"); }}
      style={[styles.vacations, { backgroundColor: android ? theme.soft : theme.fill, minHeight: android ? 40 : 36, borderRadius: android ? 20 : 18 }]}
    >
      <Icon name={ICONS.umbrella} color={android ? theme.onSoft : theme.acc} size={18} />
      <Text style={[styles.vacationsText, { color: android ? theme.onSoft : theme.acc }]}>Vacaciones</Text>
    </Pressable>
  );
}

const UNKNOWN_STATUS: { label: string; tone: BadgeTone } = { label: "En revisión", tone: "muted" };

function Requests({ week }: { week: Week }) {
  const shown = week.requests.filter((request) => !request.superseded);
  if (shown.length === 0) return null;
  return (
    <ListGroup title="Sus correcciones">
      {shown.map((request, index) => {
        const status = REQUEST_STATUS[request.status] ?? UNKNOWN_STATUS;
        return (
          <ListRow
            key={request.id}
            first={index === 0}
            title={requestLine(request)}
            {...(request.note === null ? {} : { subtitle: request.note })}
            trailing={<Badge label={status.label} tone={status.tone} />}
          />
        );
      })}
    </ListGroup>
  );
}

function WeekView({ session, week, onGo, onRefresh }: { session: WorkerSession; week: Week; onGo: (start: string) => void; onRefresh: () => Promise<unknown> }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const now = clockAt(new Date(), DISPLAY_ZONE);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const blocked = week.status === "pending" && week.blocked !== null ? BLOCKED[week.blocked] : undefined;
  const answered = answeredLine(week);
  const [direction, setDirection] = useState<1 | -1>(1);
  // The last day must scroll clear of the step fixed over the tabs, whatever its height (a note, a second row).
  const [dockHeight, setDockHeight] = useState(120);

  function go(start: string) {
    setDirection(start < week.week.start ? -1 : 1);
    onGo(start);
  }

  async function confirm() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await answerWeek(session.slug, session.token, week, { answer: "confirm" });
      const now = result.week;
      if (now !== null) queryClient.setQueryData(["week", session.slug, session.token, week.week.start], now);
      if (result.kind === "refused") setNotice(WEEK_REFUSALS[result.reason] ?? "No se pudo confirmar. Intente de nuevo.");
      onGo(week.week.start);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const head = weekHead(week, now);
  const rows = weekRows(week, now);
  const action = weekAction(week);
  const blockedNote = action?.note ?? blocked ?? null;
  const insets = useSafeAreaInsets();
  const android = Platform.OS === "android";

  return (
    <View style={styles.page}>
      <Screen title="Semana" trailing={<VacationsButton />} onRefresh={onRefresh}>
        <Stepper week={week} head={head} onGo={go} />
        {/* Another week slides in from the side it comes from. */}
        <Animated.View key={week.week.start} entering={enterFrom(direction)} style={styles.days}>
          <Summary head={head} />
          {notice !== null ? <Note kind="warn">{notice}</Note> : null}
          <WeekTable week={week} rows={rows} />
        </Animated.View>
        {answered !== null ? <Text style={[styles.hint, { color: theme.ink2 }]}>{answered}</Text> : null}
        <Requests week={week} />
        {/* Room for the step fixed over the tabs. */}
        {action === null ? null : <View style={{ height: dockHeight + 12 }} />}
      </Screen>
      {action === null ? null : (
        <View onLayout={(event) => { setDockHeight(event.nativeEvent.layout.height); }} style={[styles.dock, { bottom: insets.bottom + 12, left: android ? 16 : 20, right: android ? 16 : 20, backgroundColor: theme.page }]}>
          {blockedNote === null ? null : <Text style={[styles.dockNote, { color: theme.warn }]}>{blockedNote}</Text>}
          <View style={styles.dockRow}>
            {action.primary === null ? null : (
              <View style={styles.dockMain}>
                <Button
                  title={action.primary.label}
                  disabled={busy}
                  onPress={() => {
                    const primary = action.primary;
                    if (primary?.kind === "correct") router.push({ pathname: "/correction", params: { start: week.week.start, date: primary.date } });
                    else void confirm();
                  }}
                />
              </View>
            )}
            {action.dispute ? (
              <View style={action.primary === null ? styles.dockMain : styles.dockSide}>
                <Button title="Desacuerdo" kind="secondary" onPress={() => {
                  router.push({ pathname: "/dispute", params: { start: week.week.start } });
                }} />
              </View>
            ) : null}
          </View>
        </View>
      )}
    </View>
  );
}

/** Mi semana: the days as they count, corrected from here, and the week confirmed or disputed with the phone. */
export default function WeekScreen() {
  const session = useSession((state) => state.session);
  const [start, setStart] = useState<string | null>(null);
  const { data, error, refetch } = useWeek(session, start);
  const skip = start === null && data !== undefined ? openingWeek(data) : null;

  // The week that ended, empty and with nothing to answer: this week instead, where today's marks are.
  useEffect(() => {
    if (skip !== null) setStart(skip);
  }, [skip]);

  if (session === null || data === undefined) return <LoadState error={error} onRetry={() => void refetch()} />;
  return <WeekView session={session} week={data} onGo={setStart} onRefresh={refetch} />;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  days: { gap: 10 },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 10 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  rangeBox: { flex: 1, alignItems: "center", paddingHorizontal: 8 },
  range: { fontSize: 16, lineHeight: 21, fontWeight: "600", textAlign: "center" },
  state: { fontSize: 13, lineHeight: 17, fontWeight: "500", textAlign: "center" },
  summary: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", columnGap: 12, marginHorizontal: 4, marginTop: 8 },
  worked: { fontFamily: fonts.extrabold, fontSize: 40, lineHeight: 44, letterSpacing: -1, fontVariant: ["tabular-nums"] },
  of: { fontSize: 14, lineHeight: 19, marginTop: 2 },
  // Never shrinks (it then broke letter by letter beside the total): with large text it drops to its own line, and grows to
  // the right edge there, so «faltan» and «extra» keep it.
  summaryRight: { flexGrow: 1, flexShrink: 0, alignItems: "flex-end" },
  missing: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, fontVariant: ["tabular-nums"] },
  extra: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, fontVariant: ["tabular-nums"] },
  vacations: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 6 },
  vacationsText: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  hint: { fontSize: 14, lineHeight: 19, textAlign: "center" },
  dock: { position: "absolute", gap: 8, paddingTop: 8 },
  dockNote: { fontSize: 13, lineHeight: 18, marginHorizontal: 6 },
  // Each button as wide as its words, never split: side by side where both fit, «Desacuerdo» under the step where not
  // (a narrow iPhone with «Corregir miércoles 2», or large text). What room is left goes mostly to the main step.
  dockRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  dockMain: { flexGrow: 2, flexShrink: 0, maxWidth: "100%" },
  dockSide: { flexGrow: 1, flexShrink: 0, maxWidth: "100%" },
});
