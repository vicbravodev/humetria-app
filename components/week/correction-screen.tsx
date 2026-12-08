import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { useWeek } from "../../hooks/use-week";
import { Button } from "../../lib/components/Button";
import { ListGroup } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { ReasonField } from "../../lib/components/ReasonField";
import { Sheet } from "../../lib/components/Sheet";
import { TimeField } from "../../lib/components/TimeField";
import {
  correctionChanges,
  dayDraft,
  draftLine,
  draftProblem,
  missingMarks,
  withMark,
  type DraftEntry,
  type MissingMark,
} from "../../lib/correction";
import { errorMessage } from "../../lib/error-messages";
import { fonts, useTheme } from "../../lib/tokens";
import { clockLabel, dayLine, requestCorrection, type Week, type WeekDay } from "../../lib/week";
import { CORRECTION_REFUSALS, MARK_NAMES, shortDay } from "../../lib/week-words";
import type { NextMark, WorkerSession } from "../../types/worker";

const USUAL: Record<NextMark, string> = { start: "09:00", break_start: "14:00", break_end: "15:00", end: "18:00" };
const ADD: Record<MissingMark, string> = { start: "Agregar entrada", lunch: "Agregar comida", end: "Agregar salida" };
const MIN_REASON = 10;

function was(entry: DraftEntry): string | undefined {
  if (entry.was === null) return "Nueva";
  return entry.time === entry.was ? undefined : `Era ${clockLabel(entry.was)}`;
}

function Marks({ draft, onChange }: { draft: DraftEntry[]; onChange: (draft: DraftEntry[]) => void }) {
  if (draft.length === 0) return null;
  return (
    <ListGroup title="Sus marcas">
      {draft.map((entry, index) => {
        const note = was(entry);
        return (
          <TimeField
            key={`${entry.type}-${entry.markId ?? "new"}`}
            first={index === 0}
            label={MARK_NAMES[entry.type]}
            {...(note === undefined ? {} : { subtitle: note })}
            value={entry.time}
            usual={USUAL[entry.type]}
            onChange={(time) => {
              onChange(draft.map((other, at) => (at === index ? { ...other, time } : other)));
            }}
          />
        );
      })}
    </ListGroup>
  );
}

function Outcome({ problem, line }: { problem: string | null; line: string | null }) {
  const theme = useTheme();
  if (problem !== null) return <Text style={[styles.box, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{problem}</Text>;
  if (line === null) return null;
  return <Text style={[styles.line, { color: theme.foreground }]}>{`Así quedaría su día: ${line}`}</Text>;
}

function CorrectionForm({ session, week, day }: { session: WorkerSession; week: Week; day: WeekDay }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(() => dayDraft(day));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const problem = draftProblem(draft);
  const changes = correctionChanges(day.date, draft);
  const ready = problem === null && changes.length > 0 && reason.trim().length >= MIN_REASON && !busy;

  async function send() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await requestCorrection(session.slug, session.token, { changes, reason: reason.trim(), start: week.week.start });
      if (result.kind === "refused") {
        setNotice(CORRECTION_REFUSALS[result.reason] ?? "No se pudo enviar la corrección. Intente de nuevo.");
        return;
      }
      queryClient.setQueryData(["week", session.slug, session.token, week.week.start], result.week);
      void queryClient.invalidateQueries({ queryKey: ["week"], predicate: (query) => query.queryKey[3] !== week.week.start });
      router.back();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title={`Corregir ${shortDay(day.date)}`} onClose={() => {
      router.back();
    }}>
      <Text style={[styles.line, { color: theme.mutedForeground }]}>{`Como quedó: ${dayLine(day)}`}</Text>
      <Marks draft={draft} onChange={setDraft} />
      <View style={styles.adds}>
        {missingMarks(draft).map((which) => (
          <Button key={which} kind="secondary" title={ADD[which]} onPress={() => {
            setDraft(withMark(draft, which));
          }} />
        ))}
      </View>
      <Outcome problem={problem} line={changes.length > 0 ? draftLine(draft) : null} />
      <ReasonField value={reason} onChange={setReason} min={MIN_REASON} max={500} placeholder="Por ejemplo: el checador no leyó mi gafete al llegar." />
      {notice !== null ? <Text accessibilityRole="alert" style={[styles.box, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text> : null}
      <Button title="Enviar a RH" disabled={!ready} onPress={() => void send()} />
      <Text style={[styles.hint, { color: theme.mutedForeground }]}>RH la revisa. En Su semana verá si la aprueba o la rechaza.</Text>
    </Sheet>
  );
}

/** Corregir un día: the marks as they were taken, the hours to change or add, and the reason, signed by the phone. */
export default function CorrectionScreen() {
  const session = useSession((state) => state.session);
  const { start, date } = useLocalSearchParams<{ start: string; date: string }>();
  const { data, error, refetch } = useWeek(session, start);
  const day = data?.days.find((candidate) => candidate.date === date);

  if (session === null || data === undefined || day === undefined) return <LoadState error={error} onRetry={() => void refetch()} />;
  return <CorrectionForm session={session} week={data} day={day} />;
}

const styles = StyleSheet.create({
  line: { fontSize: 16, fontFamily: fonts.regular },
  adds: { gap: 10 },
  box: { fontSize: 15, fontFamily: fonts.medium, padding: 12, borderRadius: 16, overflow: "hidden" },
  hint: { fontSize: 14, fontFamily: fonts.regular, textAlign: "center" },
});
