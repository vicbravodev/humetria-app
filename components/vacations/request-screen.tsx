import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { useVacations } from "../../hooks/use-vacations";
import { pickDay, shortDate, type DateRange } from "../../lib/calendar";
import { Button } from "../../lib/components/Button";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Segmented } from "../../lib/components/Segmented";
import { Sheet } from "../../lib/components/Sheet";
import { Icon, ICONS } from "../../lib/components/Icon";
import { errorMessage } from "../../lib/error-messages";
import { spacing, useTheme } from "../../lib/tokens";
import { Note } from "../../lib/components/Note";
import { dayChips, LEAVE_REFUSALS, previewWords } from "../../lib/vacation-words";
import { fetchVacations, previewLeave, requestLeave, type LeaveRequest, type Vacations } from "../../lib/vacations";
import type { WorkerSession } from "../../types/worker";
import { MonthCalendar } from "./month-calendar";
import { SentScreen } from "./sent-screen";

/** The requests whose days are taken: waiting or approved. */
const TAKES_DAYS = ["requested", "approved"];

type Kind = "vacation" | "leave";

function DateCell({ label, value, active }: { label: string; value: string | null; active: boolean }) {
  const theme = useTheme();
  const android = Platform.OS === "android";
  return (
    <View style={[styles.cell, { borderColor: active ? theme.primary : theme.border, borderWidth: active ? 2 : 1, borderRadius: android ? 8 : 14 }]}>
      <Text style={[styles.cellLabel, { color: theme.mutedForeground }]}>{label}</Text>
      <Text style={[styles.cellValue, { color: value === null ? theme.mutedForeground : theme.foreground }]}>{value === null ? "Elija una fecha" : shortDate(value)}</Text>
    </View>
  );
}

function LeaveTypes({ vacations, value, onChange }: { vacations: Vacations; value: string | null; onChange: (id: string) => void }) {
  const theme = useTheme();
  return (
    <ListGroup title="Tipo de permiso">
      {vacations.types.map((type, index) => (
        <Pressable key={type.id} accessibilityRole="radio" accessibilityLabel={type.name} accessibilityState={{ checked: type.id === value }} onPress={() => {
          onChange(type.id);
        }}>
          <ListRow first={index === 0} title={type.name} trailing={type.id === value ? <Icon name={ICONS.check} color={theme.primary} /> : null} />
        </Pressable>
      ))}
    </ListGroup>
  );
}

function usePreview(session: WorkerSession, range: DateRange, leaveTypeId: string | null) {
  const { start, end } = range;
  return useQuery({
    queryKey: ["leave-preview", session.slug, session.token, start, end, leaveTypeId],
    queryFn: () => previewLeave(session.slug, session.token, { startsOn: start ?? "", endsOn: end ?? "", leaveTypeId }),
    enabled: start !== null && end !== null,
    retry: false,
  });
}

function RequestForm({ session, vacations }: { session: WorkerSession; vacations: Vacations }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const setSession = useSession((state) => state.setSession);
  const [kind, setKind] = useState<Kind>("vacation");
  const [typeId, setTypeId] = useState<string | null>(vacations.types.length === 1 ? (vacations.types[0]?.id ?? null) : null);
  const [range, setRange] = useState<DateRange>({ start: null, end: null });
  const [month, setMonth] = useState(vacations.today.slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [sent, setSent] = useState<{ request: LeaveRequest; after: Vacations | null } | null>(null);
  const leaveTypeId = kind === "leave" ? typeId : null;
  const { data: preview, error: previewError } = usePreview(session, range, leaveTypeId);
  const shown = preview?.kind === "preview" ? previewWords(preview.preview, range, vacations, leaveTypeId) : null;
  const refused = preview?.kind === "refused" ? (LEAVE_REFUSALS[preview.reason] ?? "No se pueden pedir esas fechas.") : null;
  const ready = shown !== null && (kind === "vacation" || typeId !== null) && !busy;

  async function send() {
    if (range.start === null || range.end === null) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await requestLeave(session, { startsOn: range.start, endsOn: range.end, leaveTypeId, note: "" }, setSession);
      if (result.kind === "refused") {
        setNotice(LEAVE_REFUSALS[result.reason] ?? "No se pudo enviar la solicitud. Intente de nuevo.");
        return;
      }
      // The balance as Vacaciones will show it (the session may have been renewed while sending).
      const now = useSession.getState().session ?? session;
      const after = await queryClient
        .query({ queryKey: ["vacations", now.slug, now.token, 1], queryFn: () => fetchVacations(now.slug, now.token, 1), staleTime: 0 })
        .catch(() => null);
      void queryClient.invalidateQueries({ queryKey: ["vacations"] });
      setSent({ request: result.request, after });
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (sent !== null) return <SentScreen request={sent.request} before={vacations} after={sent.after} />;

  const days = dayChips(vacations).free;
  const asked = vacations.requests.data.filter((request) => TAKES_DAYS.includes(request.status));
  return (
    <Sheet title="Pedir días" onClose={() => {
      router.back();
    }}>
      <Text style={[styles.lead, { color: theme.mutedForeground }]}>{`Le quedan ${String(days)} ${days === 1 ? "día libre" : "días libres"}. Quien la apruebe verá su solicitud.`}</Text>
      {vacations.types.length > 0 ? (
        <Segmented options={[{ value: "vacation", label: "Vacaciones" }, { value: "leave", label: "Permiso" }]} value={kind} onChange={setKind} />
      ) : null}
      {kind === "leave" && vacations.types.length > 1 ? <LeaveTypes vacations={vacations} value={typeId} onChange={setTypeId} /> : null}
      <View style={styles.cells}>
        <DateCell label="Primer día" value={range.start} active={range.start === null || range.end !== null} />
        <DateCell label="Último día" value={range.end} active={range.start !== null && range.end === null} />
      </View>
      <MonthCalendar month={month} range={range} asked={asked} holidays={vacations.holidays} today={vacations.today} onMonth={setMonth} onPick={(date) => {
        setRange(pickDay(range, date));
      }} />
      {shown !== null ? (
        <Note kind="info" icon="umbrella" lead={`${shown.title}.`}>{shown.body}</Note>
      ) : null}
      {refused !== null || previewError !== null ? <Note kind="warn">{refused ?? errorMessage(previewError)}</Note> : null}
      {notice !== null ? <Note kind="warn">{notice}</Note> : null}
      <Button title="Enviar solicitud" disabled={!ready} onPress={() => void send()} />
    </Sheet>
  );
}

/** «Pedir días»: vacations or a leave, the dates on the calendar and what they would take, before sending. */
export default function RequestScreen() {
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useVacations(session, 1);

  if (session === null || data === undefined) return <LoadState error={error} onRetry={() => void refetch()} />;
  return <RequestForm session={session} vacations={data} />;
}

const styles = StyleSheet.create({
  lead: { fontSize: 15, fontWeight: "400", marginTop: -spacing.sm },
  cells: { flexDirection: "row", gap: 10 },
  cell: { flex: 1, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  cellLabel: { fontSize: 13, fontWeight: "400" },
  cellValue: { fontSize: 17, fontWeight: "600" },
  preview: { padding: 14, borderRadius: 16, gap: 4 },
  previewTitle: { fontSize: 17, fontWeight: "600" },
  previewBody: { fontSize: 15, lineHeight: 21, fontWeight: "400" },
  box: { fontSize: 15, fontWeight: "500", padding: 12, borderRadius: 16, overflow: "hidden" },
});
