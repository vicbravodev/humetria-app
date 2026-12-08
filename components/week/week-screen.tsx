import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { useWeek } from "../../hooks/use-week";
import { Badge, type BadgeTone } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { durationLabel } from "../../lib/day";
import { errorMessage } from "../../lib/error-messages";
import { fonts, MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";
import { answerWeek, dayLine, rangeLabel, type Week } from "../../lib/week";
import { answeredLine, BLOCKED, REQUEST_STATUS, requestLine, shortDay, WEEK_REFUSALS, WEEK_STATUS } from "../../lib/week-words";
import type { WorkerSession } from "../../types/worker";

function Nav({ week, onGo }: { week: Week; onGo: (start: string) => void }) {
  const theme = useTheme();
  const total = durationLabel(week.summary.ordinaryMinutes + week.summary.overtimeMinutes);
  return (
    <View style={styles.nav}>
      <Pressable accessibilityRole="button" accessibilityLabel="Semana anterior" style={styles.navButton} onPress={() => {
        onGo(week.previous);
      }}>
        <Icon name={ICONS.back} color={theme.primary} />
      </Pressable>
      <View style={styles.navText}>
        <Text style={[styles.range, { color: theme.foreground }]}>{rangeLabel(week.week)}</Text>
        <Text style={[styles.total, { color: theme.mutedForeground }]}>{total}</Text>
      </View>
      {week.next !== null ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Semana siguiente" style={styles.navButton} onPress={() => {
          if (week.next !== null) onGo(week.next);
        }}>
          <Icon name={ICONS.chevron} color={theme.primary} />
        </Pressable>
      ) : <View style={styles.navButton} />}
    </View>
  );
}

function Days({ week }: { week: Week }) {
  const theme = useTheme();
  const asked = new Set(week.requests.filter((request) => request.status === "pending").map((request) => request.day));
  return (
    <ListGroup>
      {week.days.map((day, index) => {
        const line = dayLine(day);
        const hours = day.workedMinutes > 0 ? durationLabel(day.workedMinutes) : "";
        return (
          <ListRow
            key={day.date}
            first={index === 0}
            title={shortDay(day.date)}
            subtitle={line}
            accessibilityLabel={`${shortDay(day.date)}, ${line}`}
            trailing={
              <View style={styles.trailing}>
                {asked.has(day.date) ? <Badge label="Pendiente" tone="warning" /> : <Text style={[styles.hours, { color: theme.mutedForeground }]}>{hours}</Text>}
                <Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />
              </View>
            }
            onPress={() => {
              router.push({ pathname: "/correction", params: { start: week.week.start, date: day.date } });
            }}
          />
        );
      })}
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

function WeekView({ session, week, onGo }: { session: WorkerSession; week: Week; onGo: (start: string) => void }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const status = WEEK_STATUS[week.status];
  const blocked = week.status === "pending" && week.blocked !== null ? BLOCKED[week.blocked] : undefined;
  const answered = answeredLine(week);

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
    <Screen title="Su semana">
      <View style={styles.badge}><Badge label={status.label} tone={status.tone} /></View>
      <Nav week={week} onGo={onGo} />
      {notice !== null ? <Text accessibilityRole="alert" style={[styles.notice, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text> : null}
      <Days week={week} />
      <Text style={[styles.hint, { color: theme.mutedForeground }]}>Toque un día para corregirlo.</Text>
      {blocked !== undefined ? <Text style={[styles.hint, { color: theme.foreground }]}>{blocked}</Text> : null}
      {answered !== null ? <Text style={[styles.hint, { color: theme.mutedForeground }]}>{answered}</Text> : null}
      {week.mayConfirm ? <Button title="Confirmar mi semana" disabled={busy} onPress={() => void confirm()} /> : null}
      {week.mayDispute ? <Button title="No estoy de acuerdo" kind="plain" onPress={() => {
        router.push({ pathname: "/dispute", params: { start: week.week.start } });
      }} /> : null}
      <Requests week={week} />
    </Screen>
  );
}

/** Mi semana: the days as they count, corrected from here, and the week confirmed or disputed with the phone. */
export default function WeekScreen() {
  const session = useSession((state) => state.session);
  const [start, setStart] = useState<string | null>(null);
  const { data, error, refetch } = useWeek(session, start);

  if (session === null || data === undefined) return <LoadState error={error} onRetry={() => void refetch()} />;
  return <WeekView session={session} week={data} onGo={setStart} />;
}

const styles = StyleSheet.create({
  badge: { flexDirection: "row", marginTop: -8 },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  navButton: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" },
  navText: { alignItems: "center" },
  range: { fontSize: 17, fontFamily: fonts.semibold },
  total: { fontSize: 14, fontFamily: fonts.regular },
  trailing: { flexDirection: "row", alignItems: "center", gap: 6 },
  hours: { fontSize: 15, fontFamily: fonts.regular },
  hint: { fontSize: 14, fontFamily: fonts.regular, textAlign: "center" },
  notice: { fontSize: 15, fontFamily: fonts.medium, padding: 12, borderRadius: 16, overflow: "hidden" },
});
