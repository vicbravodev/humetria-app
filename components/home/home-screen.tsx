import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect } from "react";
import { Alert, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useHome } from "../../hooks/use-home";
import { useOffline } from "../../hooks/use-offline";
import { usePunch } from "../../hooks/use-punch";
import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { Button } from "../../lib/components/Button";
import { FlashBanner } from "../../lib/components/FlashBanner";
import { LoadState } from "../../lib/components/LoadState";
import { PullRefresh } from "../../lib/components/PullRefresh";
import { bandDate, type Day, dayPlan } from "../../lib/day";
import { syncExitReminder } from "../../lib/exit-reminder";
import { dayGlance, syncGlances } from "../../lib/glance";
import { dayTimeline } from "../../lib/timeline";
import { useTheme } from "../../lib/tokens";
import type { HomeData, NextMark } from "../../types/worker";
import { AgreementCard } from "./agreement-card";
import { DayBand } from "./day-band";
import { MarkTimeline } from "./mark-timeline";
import { OfflineHome } from "./offline-home";
import { OfflineQueue } from "./offline-queue";

function mark(type: NextMark) {
  router.push({ pathname: "/mark", params: { type } });
}

/** Going back to work after the exit opens the day again: asked once, so a stray touch never does it. */
function confirmBack() {
  Alert.alert("¿Regresó a trabajar?", "Se registrará una nueva entrada y su jornada se abrirá de nuevo.", [
    { text: "Cancelar", style: "cancel" },
    { text: "Sí, regresé", onPress: () => { mark("start"); } },
  ]);
}

/** The action under the band: the probable next step big, the other as a link; after the exit, only the way back, small. */
function Actions({ day, now }: { day: Day; now: Date }) {
  const plan = dayPlan(day, now);
  const { primary, secondary } = plan;
  return (
    <View style={styles.actions}>
      {primary !== null ? <Button title={primary.label} onPress={() => { mark(primary.type); }} /> : null}
      {secondary !== null ? (
        <Button
          title={secondary.label}
          kind="plain"
          onPress={() => {
            if (plan.state === "finished") confirmBack();
            else mark(secondary.type);
          }}
        />
      ) : null}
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
  const now = new Date(data.now);
  const { day } = data;
  const timezone = day?.timezone ?? "America/Mexico_City";
  const phone = queued.map((item) => ({ type: item.item.type, at: item.createdAt }));
  const lightText = theme.onBand.toLowerCase() === "#ffffff";

  // The clock and the battery sit on the band: in its text color while Hoy is in front, as the phone's elsewhere.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setStyle(lightText ? "light" : "dark");
      return () => {
        StatusBar.setStyle("auto");
      };
    }, [lightText]),
  );

  return (
    <View style={styles.page}>
      <ScrollView
        style={{ backgroundColor: Platform.OS === "android" ? theme.surface : theme.card }}
        refreshControl={<PullRefresh onRefresh={onRefresh} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
      >
        <DayBand company={data.company} date={bandDate(now, timezone)} place={day?.center ?? data.company.name} day={day} now={now} waiting={queued.length} />
        <View style={styles.body}>
          <FlashBanner />
          {day === null ? null : punch.data?.agreement ? <AgreementCard /> : <Actions day={day} now={now} />}
          {day === null ? null : <MarkTimeline rows={dayTimeline(day, phone)} />}
          <OfflineQueue />
        </View>
      </ScrollView>
      {/* Under the clock and the battery, the band's color stays put: what scrolls passes beneath it, not over them. */}
      <View pointerEvents="none" style={[styles.statusBar, { height: insets.top, backgroundColor: theme.band }]} />
    </View>
  );
}

/** Hoy: the company's band with the hours, the next step, and the marks of the day with what proved each. */
export default function HomeScreen() {
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useHome(session);

  useEffect(() => {
    if (data === undefined) return;
    const now = new Date(data.now);
    void syncExitReminder(data.day, now);
    void syncGlances(dayGlance(data.day, now, data.company));
  }, [data]);

  if (data === undefined) {
    if (error instanceof ApiError && error.code === "network_error") return <OfflineHome />;
    return <LoadState error={error} onRetry={() => void refetch()} />;
  }
  return <Today data={data} onRefresh={refetch} />;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  statusBar: { position: "absolute", top: 0, left: 0, right: 0 },
  body: { paddingHorizontal: 20, paddingTop: 16, gap: 18 },
  actions: { gap: 4 },
});
