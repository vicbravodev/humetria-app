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
import { useFlash } from "../../lib/flash";
import { fonts, spacing, useTheme } from "../../lib/tokens";
import { availableDays, LEAVE_REFUSALS, previewWords } from "../../lib/vacation-words";
import { previewLeave, requestLeave, type Vacations } from "../../lib/vacations";
import type { WorkerSession } from "../../types/worker";
import { MonthCalendar } from "./month-calendar";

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
      void queryClient.invalidateQueries({ queryKey: ["vacations"] });
      useFlash.getState().show({ title: "Solicitud enviada", body: "Le avisaremos cuando la respondan." });
      router.back();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const days = availableDays(vacations);
  return (
    <Sheet title="Pedir días" onClose={() => {
      router.back();
    }}>
      <Text style={[styles.lead, { color: theme.mutedForeground }]}>{`Le quedan ${String(days)} ${days === 1 ? "día" : "días"}. Quien la apruebe verá su solicitud.`}</Text>
      {vacations.types.length > 0 ? (
        <Segmented options={[{ value: "vacation", label: "Vacaciones" }, { value: "leave", label: "Permiso" }]} value={kind} onChange={setKind} />
      ) : null}
      {kind === "leave" && vacations.types.length > 1 ? <LeaveTypes vacations={vacations} value={typeId} onChange={setTypeId} /> : null}
      <View style={styles.cells}>
        <DateCell label="Primer día" value={range.start} active={range.start === null || range.end !== null} />
        <DateCell label="Último día" value={range.end} active={range.start !== null && range.end === null} />
      </View>
      <MonthCalendar month={month} range={range} holidays={vacations.holidays} today={vacations.today} onMonth={setMonth} onPick={(date) => {
        setRange(pickDay(range, date));
      }} />
      {shown !== null ? (
        <View accessibilityRole="summary" style={[styles.preview, { backgroundColor: theme.accent }]}>
          <Text style={[styles.previewTitle, { color: theme.foreground }]}>{shown.title}</Text>
          {shown.body === "" ? null : <Text style={[styles.previewBody, { color: theme.foreground }]}>{shown.body}</Text>}
        </View>
      ) : null}
      {refused !== null || previewError !== null ? (
        <Text style={[styles.box, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{refused ?? errorMessage(previewError)}</Text>
      ) : null}
      {notice !== null ? <Text accessibilityRole="alert" style={[styles.box, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text> : null}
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
  lead: { fontSize: 15, fontFamily: fonts.regular, marginTop: -spacing.sm },
  cells: { flexDirection: "row", gap: 10 },
  cell: { flex: 1, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  cellLabel: { fontSize: 13, fontFamily: fonts.regular },
  cellValue: { fontSize: 17, fontFamily: fonts.semibold },
  preview: { padding: 14, borderRadius: 16, gap: 4 },
  previewTitle: { fontSize: 17, fontFamily: fonts.semibold },
  previewBody: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular },
  box: { fontSize: 15, fontFamily: fonts.medium, padding: 12, borderRadius: 16, overflow: "hidden" },
});
