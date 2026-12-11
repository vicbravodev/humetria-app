import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { type LayoutChangeEvent, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useHome } from "../../hooks/use-home";
import { todayFlags, useMarkFlags } from "../../hooks/use-mark-flags";
import { useOffline } from "../../hooks/use-offline";
import { usePunch } from "../../hooks/use-punch";
import { useSession } from "../../hooks/use-session";
import { useUpcoming } from "../../hooks/use-upcoming";
import { useWeek } from "../../hooks/use-week";
import { ApiError } from "../../lib/api";
import { Button } from "../../lib/components/Button";
import { FlashBanner } from "../../lib/components/FlashBanner";
import { ICONS } from "../../lib/components/Icon";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { PullRefresh } from "../../lib/components/PullRefresh";
import { type MenuItem, ThumbButton } from "../../lib/components/ThumbButton";
import { mondayOf } from "../../lib/calendar";
import { bandDate, type Day, dayPlan, durationLabel, localDate } from "../../lib/day";
import { dayCard, type Flagged } from "../../lib/day-card";
import { daySummary, scheduleSummary, weekLine, type WeekHours } from "../../lib/day-summary";
import { dayGlance, syncGlances } from "../../lib/glance";
import { planReminders, syncReminders } from "../../lib/reminders";
import { useTheme } from "../../lib/tokens";
import type { Week } from "../../lib/week";
import { weekPlanned } from "../../lib/week-bars";
import type { HomeData, NextMark } from "../../types/worker";
import { AgreementCard } from "./agreement-card";
import { DayBand, useHoursVisible } from "./day-band";
import { DaySummaryCard } from "./day-summary-card";
import { OfflineHome } from "./offline-home";
import { OfflineQueue } from "./offline-queue";
import { PunchCard } from "./punch-card";

/** Over the tabs: iPhone's floating bar, Android's navigation bar. */

function mark(type: NextMark) {
  router.push({ pathname: "/mark", params: { type } });
}

function correct(date: string) {
  router.push({ pathname: "/correction", params: { start: mondayOf(date), date } });
}

/** The week before today, from Mi semana of this week: what was worked and what was agreed. */
function weekHours(week: Week | undefined, today: string): WeekHours | null {
  if (week === undefined) return null;
  const before = week.days.filter((day) => day.date < today).reduce((total, day) => total + day.workedMinutes, 0);
  const scheduled = weekPlanned(week.days);
  return scheduled > 0 ? { before, scheduled } : null;
}

/** «El regreso de las 15:01 quedó fuera de la zona y Recursos Humanos lo verá señalado. ¿Fue un error? Pida una corrección.» */
function flaggedText(flag: Flagged): string {
  const what = { outside_zone: "quedó fuera de la zona", away_center: "se tomó fuera de su centro", no_location: "se tomó sin ubicación" }[flag.reason];
  const article = flag.label === "salida" || flag.label === "comida" || flag.label === "pausa" || flag.label === "entrada" ? "La" : "El";
  const subject = flag.label === "comida" ? "salida a comer" : flag.label;
  const adjective = article === "La" ? "señalada" : "señalado";
  return `${article} ${subject} de las ${flag.time} ${what} y Recursos Humanos ${article === "La" ? "la" : "lo"} verá ${adjective}. ¿Fue un error? `;
}

/** The step where the thumb reaches: the probable next one, the others in the menu; after the exit, only the way back. */
function Dock({ day, now, today, visible, onHeight }: { day: Day; now: Date; today: string; visible: boolean; onHeight: (height: number) => void }) {
  const plan = dayPlan(day, now);
  const insets = useSafeAreaInsets();
  // Inside the tabs the safe area already ends at the bar: the step floats 12 pt over it, as the canvas.
  const bottom = insets.bottom + DOCK_GAP;
  const { primary, secondary } = plan;
  const measure = (event: LayoutChangeEvent) => { onHeight(event.nativeEvent.layout.height); };
  if (plan.state === "finished") {
    return (
      <View testID="home-dock" onLayout={measure} style={[styles.dock, { bottom }]}>
        {secondary === null ? null : <Button title="Regresé a trabajar" kind="secondary" onPress={() => { mark("start"); }} />}
      </View>
    );
  }
  if (primary === null) return null;
  const menu: MenuItem[] = [
    ...(secondary === null ? [] : [{ label: secondary.label, icon: secondary.type === "end" ? ICONS.exit : ICONS.pause, onPress: () => { mark(secondary.type); } }]),
    ...(plan.state === "not_started" ? [] : [{ label: "Pedir una corrección", icon: ICONS.document, onPress: () => { correct(today); } }]),
  ];
  const last = day.marks.at(-1);
  const away = last === undefined ? 0 : Math.max(0, Math.floor((now.getTime() - Date.parse(last.at)) / 60_000));
  // With the hours hidden, the button keeps them hidden too.
  const sub = !visible ? null : plan.state === "working" ? `Lleva ${durationLabel(plan.worked)}` : plan.state === "on_break" ? `Lleva ${durationLabel(away)} de comida` : null;
  return (
    <View testID="home-dock" onLayout={measure} style={[styles.dock, { bottom }]}>
      <ThumbButton label={primary.label} sub={sub} onPress={() => { mark(primary.type); }} menu={menu} />
    </View>
  );
}

function Today({ data, onRefresh }: { data: HomeData; onRefresh: () => Promise<unknown> }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const session = useSession((state) => state.session);
  // The agreement pending, from the screen of Marcar: only for a company that keeps attendance in the app.
  const punch = usePunch(data.day === null ? null : session);
  const queued = useOffline((state) => state.marks).filter((item) => item.state === "queued");
  // The step at the bottom floats over the page: the page ends as far under it as the step is tall (larger with large text).
  const [dock, setDock] = useState(0);
  const flags = useMarkFlags();
  const visible = useHoursVisible();
  const now = new Date(data.now);
  const { day } = data;
  const timezone = day?.timezone ?? "America/Mexico_City";
  const today = localDate(now, timezone);
  const week = useWeek(day === null ? null : session, today);
  const phone = queued.map((item) => ({ type: item.item.type, at: item.createdAt }));
  const lightText = theme.onBand.toLowerCase() === "#ffffff";
  const agreement = punch.data?.agreement ?? null;

  // The clock and the battery sit on the band: in its text color while Hoy is in front, as the phone's elsewhere.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setStyle(lightText ? "light" : "dark");
      return () => {
        StatusBar.setStyle("auto");
      };
    }, [lightText]),
  );

  const card = day === null ? null : dayCard(day, phone, todayFlags(flags, today));
  const hours = weekHours(week.data, today);
  const lunch = day?.schedule?.lunchMinutes ?? null;
  const plan = day === null ? null : dayPlan(day, now);
  // With the hours hidden, the exit time hides too: the hours worked could be read from it. Before the entry nothing has been
  // worked: the schedule of today shows, without the week's hours. Once started, the agreed schedule stays, empty (Victor,
  // 2026-12-09: «Mantener la barra del horario»), and fills when the person confirms or marks.
  const summary = day === null ? null : visible ? daySummary(day, now, hours) : plan?.state === "not_started" ? daySummary(day, now, null) : scheduleSummary(day);

  return (
    <View style={[styles.page, { backgroundColor: theme.page }]}>
      <ScrollView testID="home-scroll" refreshControl={<PullRefresh onRefresh={onRefresh} />} contentContainerStyle={{ paddingBottom: insets.bottom + Math.max(96, dock + DOCK_GAP + 16) }}>
        <DayBand company={data.company} date={bandDate(now, timezone)} place={day?.center ?? data.company.name} day={day} now={now} lunchMinutes={lunch} />
        <View style={styles.body}>
          {card === null ? null : <PunchCard cells={card.cells} flagged={card.flagged.length} />}
          {/* Right under the card, as the canvas: below the summary it fell behind the step at the bottom. */}
          {card?.flagged.map((flag) => (
            <Note key={`${flag.label}-${flag.time}`} kind="warn">
              <Text style={[styles.flagged, { color: theme.warn }]}>
                {flaggedText(flag)}
                <Text accessibilityRole="link" style={styles.link} onPress={() => { correct(today); }}>Pida una corrección</Text>.
              </Text>
            </Note>
          ))}
          {queued.length > 0 ? (
            <Note kind="warn" icon="offline" lead="Sin señal.">
              {queued.length === 1
                ? "Su marca quedó guardada y firmada en el teléfono; se envía sola al volver la red."
                : `Sus ${String(queued.length)} marcas quedaron guardadas y firmadas en el teléfono; se envían solas al volver la red.`}
            </Note>
          ) : null}
          <FlashBanner />
          {agreement === null ? null : <AgreementCard />}
          {summary === null ? null : <DaySummaryCard summary={summary} week={!visible || hours === null || plan === null ? null : weekLine(hours, plan.worked)} />}
          <OfflineQueue />
        </View>
      </ScrollView>
      {/* Under the clock and the battery, the band's color stays put: what scrolls passes beneath it, not over them. */}
      <View pointerEvents="none" style={[styles.statusBar, { height: insets.top, backgroundColor: theme.band }]} />
      {day === null || agreement !== null ? null : <Dock day={day} now={now} today={today} visible={visible} onHeight={setDock} />}
    </View>
  );
}

/** Hoy: the company's band with the h and the hours, the punch card of the day, when the person leaves, and the next step. */
export default function HomeScreen() {
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useHome(session);
  const offline = useOffline((state) => state.marks);
  const today = data === undefined || data.day === null ? null : localDate(new Date(data.now), data.day.timezone);
  const upcoming = useUpcoming(today === null ? null : session, today);
  // While the next days are first read, the reminders wait: putting today's alone would take the others away a moment.
  const reading = upcoming.isPending && upcoming.fetchStatus === "fetching";

  // The amber of today's flagged marks, kept in the phone (Hoy's API does not say it).
  useEffect(() => {
    void useMarkFlags.getState().restore();
  }, []);

  useEffect(() => {
    if (data === undefined) return;
    void syncGlances(dayGlance(data.day, new Date(data.now), data.company));
  }, [data]);

  // What the reminders were last reckoned from.
  const reckoned = useRef<{ data: HomeData; queued: number } | null>(null);

  // The reminders to mark, each time Hoy reads the day: from its marks, the ones waiting in the phone and the next days.
  useEffect(() => {
    if (data === undefined || reading) return;
    // A server without the next days yet (404) leaves today's from the marks; any other failure leaves them all as they are.
    const missing = upcoming.error instanceof ApiError && upcoming.error.status === 404;
    if (upcoming.isError && upcoming.data === undefined && !missing) return;
    const queued = offline.filter((item) => item.state === "queued").map((item) => ({ type: item.item.type, at: item.createdAt }));
    const last = reckoned.current;
    reckoned.current = { data, queued: queued.length };
    // A mark kept in the phone that was just delivered is not yet in the day Hoy shows: the day is read again first, or the
    // reminder it answered would come back.
    if (last !== null && last.data === data && queued.length < last.queued) {
      void refetch();
      return;
    }
    void syncReminders(planReminders(data.day, upcoming.data ?? null, queued, new Date(data.now)));
  }, [data, offline, reading, refetch, upcoming.data, upcoming.error, upcoming.isError]);

  if (data === undefined) {
    if (error instanceof ApiError && error.code === "network_error") return <OfflineHome />;
    return <LoadState error={error} onRetry={() => void refetch()} />;
  }
  return <Today data={data} onRefresh={refetch} />;
}

/** How far the step floats over the tab bar. */
const DOCK_GAP = 12;

const styles = StyleSheet.create({
  page: { flex: 1 },
  statusBar: { position: "absolute", top: 0, left: 0, right: 0 },
  body: { marginTop: -40, paddingHorizontal: 16, gap: 12 },
  dock: { position: "absolute", left: Platform.OS === "android" ? 16 : 20, right: Platform.OS === "android" ? 16 : 20 },
  flagged: { fontSize: Platform.OS === "android" ? 14 : 15, lineHeight: 20 },
  link: { fontWeight: "600", textDecorationLine: "underline" },
});
