import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { useVacations } from "../../hooks/use-vacations";
import { Badge } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { errorMessage } from "../../lib/error-messages";
import { useTheme } from "../../lib/tokens";
import { availableDays, dateSpan, holidaysIn, LEAVE_STATUS_TONE } from "../../lib/vacation-words";
import { cancelLeave, type LeaveRequest, type Vacations } from "../../lib/vacations";
import type { WorkerSession } from "../../types/worker";

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function daysLine(request: LeaveRequest, holidays: readonly string[]): string {
  const days = `${String(request.workingDays)} ${request.workingDays === 1 ? "día laborable" : "días laborables"}`;
  const inside = holidaysIn(holidays, request.startsOn, request.endsOn);
  const [only] = inside;
  if (inside.length === 1 && only !== undefined) {
    const [, month = 1, day = 1] = only.split("-").map(Number);
    return `${days} · el ${String(day)} de ${MONTHS[month - 1] ?? ""} es festivo`;
  }
  return inside.length > 1 ? `${days} · ${String(inside.length)} festivos no cuentan` : days;
}

function balanceLine(request: LeaveRequest, vacations: Vacations): string | null {
  if (request.type !== null) return "Este permiso no usa días de vacaciones.";
  if (request.status !== "requested") return null;
  const today = availableDays(vacations);
  // What would be left counts every request still waiting (this one among them), as Vacaciones does.
  const after = Math.max(0, today - Math.max(vacations.waiting, request.workingDays));
  return request.hadBalance ? `${String(today)} hoy · ${String(after)} si la aprueban` : `${String(today)} hoy · no le alcanzan: quien la apruebe lo verá`;
}

function Facts({ request, vacations }: { request: LeaveRequest; vacations: Vacations }) {
  const theme = useTheme();
  const balance = balanceLine(request, vacations);
  return (
    <ListGroup>
      <ListRow first title={request.type ?? "Vacaciones"} subtitle={daysLine(request, vacations.holidays)} leading={<Icon name={ICONS.sun} color={theme.primary} />} />
      {balance !== null ? <ListRow title="Saldo" subtitle={balance} leading={<Icon name={ICONS.calendar} color={theme.primary} />} /> : null}
      {request.rejectionReason !== null ? <ListRow title="Motivo del rechazo" subtitle={request.rejectionReason} leading={<Icon name={ICONS.document} color={theme.primary} />} /> : null}
    </ListGroup>
  );
}

function Detail({ session, vacations, shown }: { session: WorkerSession; vacations: Vacations; shown: LeaveRequest }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const setSession = useSession((state) => state.setSession);
  const [request, setRequest] = useState(shown);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function cancel() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await cancelLeave(session, request.id, setSession);
      if (result.kind === "already_decided") {
        setNotice("Esta solicitud ya se respondió y no se puede cancelar desde aquí.");
        return;
      }
      setRequest(result.request);
      void queryClient.invalidateQueries({ queryKey: ["vacations"] });
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function ask() {
    Alert.alert("¿Cancelar esta solicitud?", "Sus fechas quedan libres. Si ya estaba aprobada, los días vuelven a su saldo.", [
      { text: "No", style: "cancel" },
      { text: "Sí, cancelar", style: "destructive", onPress: () => void cancel() },
    ]);
  }

  return (
    <Screen title={dateSpan(request.startsOn, request.endsOn)} onBack={() => {
      router.back();
    }}>
      <View style={styles.badge}><Badge label={request.statusLabel} tone={LEAVE_STATUS_TONE[request.status] ?? "muted"} /></View>
      <Facts request={request} vacations={vacations} />
      {notice !== null ? <Text accessibilityRole="alert" style={[styles.box, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text> : null}
      {request.canCancel ? <Button kind="plain" danger title="Cancelar solicitud" disabled={busy} onPress={ask} /> : null}
    </Screen>
  );
}

/** A request of days: what it takes, how the balance would stay, why it was rejected, and «Cancelar solicitud». */
export default function DetailScreen() {
  const session = useSession((state) => state.session);
  const { id, page } = useLocalSearchParams<{ id: string; page: string }>();
  const { data, error, refetch } = useVacations(session, Number(page) || 1);
  const shown = data?.requests.data.find((request) => request.id === id);

  if (session === null || data === undefined || shown === undefined) return <LoadState error={error} onRetry={() => void refetch()} />;
  return <Detail session={session} vacations={data} shown={shown} />;
}

const styles = StyleSheet.create({
  badge: { flexDirection: "row", marginTop: -8 },
  box: { fontSize: 15, fontWeight: "500", padding: 12, borderRadius: 16, overflow: "hidden" },
});
