import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { useHome } from "../../hooks/use-home";
import { useSession } from "../../hooks/use-session";
import { useWeek } from "../../hooks/use-week";
import { Badge, type BadgeTone } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { GlassButton } from "../../lib/components/GlassButton";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { durationLabel } from "../../lib/day";
import { errorMessage } from "../../lib/error-messages";
import { enterFrom } from "../../lib/motion";
import { fonts, MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";
import { answerWeek, openingWeek, rangeLabel, type Week } from "../../lib/week";
import { clockAt, type DayClock, openMinutes, weekPlanned } from "../../lib/week-bars";
import { WeekBars } from "./week-bars";
import { answeredLine, BLOCKED, REQUEST_STATUS, requestLine, WEEK_REFUSALS, WEEK_STATUS } from "../../lib/week-words";
import type { WorkerSession } from "../../types/worker";

/** Where the week's days are counted, as the rest of the app shows them. */
const DISPLAY_ZONE = "America/Mexico_City";

function Nav({ week, onGo }: { week: Week; onGo: (start: string) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.nav}>
      <GlassButton label="Semana anterior" onPress={() => {
        onGo(week.previous);
      }}>
        <Icon name={ICONS.back} color={theme.foreground} />
      </GlassButton>
      <Text style={[styles.range, { color: theme.foreground }]}>{rangeLabel(week.week)}</Text>
      {week.next !== null ? (
        <GlassButton label="Semana siguiente" onPress={() => {
          if (week.next !== null) onGo(week.next);
        }}>
          <Icon name={ICONS.chevron} color={theme.foreground} />
        </GlassButton>
      ) : <View style={styles.navButton} />}
    </View>
  );
}

function Total({ week, now }: { week: Week; now: DayClock }) {
  const theme = useTheme();
  const status = WEEK_STATUS[week.status];
  // The server counts closed stretches; today's open one counts up to now, as in its row.
  const worked = week.summary.ordinaryMinutes + week.summary.overtimeMinutes + week.days.reduce((total, day) => total + openMinutes(day, now), 0);
  const planned = weekPlanned(week.days);
  const tone = { warning: theme.warningForeground, danger: theme.danger, success: theme.primary, muted: theme.mutedForeground }[status.tone];
  return (
    <View style={styles.total}>
      <View>
        <Text style={[styles.totalHours, { color: theme.foreground }]}>{`${String(Math.floor(worked / 60))}:${String(worked % 60).padStart(2, "0")}`}</Text>
        {planned > 0 ? <Text style={[styles.totalOf, { color: theme.mutedForeground }]}>{`de ${durationLabel(planned)} en la semana`}</Text> : null}
      </View>
      <Text style={[styles.status, { color: tone }]}>{status.label}</Text>
    </View>
  );
}

function Vacations() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const { data } = useHome(session);
  const section = data?.sections.find((item) => item.key === "vacations");
  if (section === undefined) return null;
  return (
    <ListGroup>
      <ListRow
        first
        title={section.label}
        subtitle={section.description}
        trailing={<Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />}
        onPress={() => {
          router.push("/vacations");
        }}
      />
    </ListGroup>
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
  const asked = new Set(week.requests.filter((request) => request.status === "pending").map((request) => request.day));
  const blocked = week.status === "pending" && week.blocked !== null ? BLOCKED[week.blocked] : undefined;
  const answered = answeredLine(week);
  const [direction, setDirection] = useState<1 | -1>(1);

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

  return (
    <Screen title="Semana" onRefresh={onRefresh}>
      <Nav week={week} onGo={go} />
      {/* Another week slides in from the side it comes from; the bars grow again. */}
      <Animated.View key={week.week.start} entering={enterFrom(direction)} style={styles.days}>
        <Total week={week} now={now} />
        {notice !== null ? <Text accessibilityRole="alert" style={[styles.notice, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text> : null}
        <WeekBars week={week} asked={asked} now={now} />
      </Animated.View>
      <Text style={[styles.hint, { color: theme.mutedForeground }]}>Toque un día para corregirlo.</Text>
      {blocked !== undefined ? <Text style={[styles.hint, { color: theme.foreground }]}>{blocked}</Text> : null}
      {answered !== null ? <Text style={[styles.hint, { color: theme.mutedForeground }]}>{answered}</Text> : null}
      {week.mayConfirm ? <Button title="Confirmar mi semana" disabled={busy} onPress={() => void confirm()} /> : null}
      {week.mayDispute ? <Button title="No estoy de acuerdo" kind="plain" onPress={() => {
        router.push({ pathname: "/dispute", params: { start: week.week.start } });
      }} /> : null}
      <Requests week={week} />
      <Vacations />
    </Screen>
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
  days: { gap: 18 },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  navButton: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" },
  range: { fontSize: 17, fontFamily: fonts.semibold },
  total: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },
  totalHours: { fontSize: 48, lineHeight: 54, fontFamily: fonts.semibold, letterSpacing: -1, fontVariant: ["tabular-nums"] },
  totalOf: { fontSize: 15, fontFamily: fonts.regular },
  status: { fontSize: 15, fontFamily: fonts.semibold, paddingBottom: 4 },
  hint: { fontSize: 14, fontFamily: fonts.regular, textAlign: "center" },
  notice: { fontSize: 15, fontFamily: fonts.medium, padding: 12, borderRadius: 16, overflow: "hidden" },
});
