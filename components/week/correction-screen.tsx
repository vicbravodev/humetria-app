import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams, useNavigation, usePreventRemove } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { useWeek } from "../../hooks/use-week";
import { Button } from "../../lib/components/Button";
import { Dialog } from "../../lib/components/Dialog";
import { ListGroup } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { ReasonField } from "../../lib/components/ReasonField";
import { Sheet } from "../../lib/components/Sheet";
import { TimeField, TimeWheel } from "../../lib/components/TimeField";
import {
  correctionChanges,
  draftLine,
  draftProblem,
  missingMarks,
  proposedDraft,
  USUAL_HOURS,
  withMark,
  type DraftEntry,
  type MissingMark,
} from "../../lib/correction";
import { errorMessage } from "../../lib/error-messages";
import { useTheme } from "../../lib/tokens";
import { dayLine, requestCorrection, type Week, type WeekDay } from "../../lib/week";
import { CORRECTION_REFUSALS, fullDay, MARK_NAMES } from "../../lib/week-words";
import type { WorkerSession } from "../../types/worker";

const ADD: Record<MissingMark, string> = { start: "Agregar entrada", lunch: "Agregar comida", end: "Agregar salida" };
const MIN_REASON = 10;

interface MarksProps {
  draft: DraftEntry[];
  onChange: (draft: DraftEntry[]) => void;
  selected: number;
  onSelect: (index: number) => void;
}

function Marks({ draft, onChange, selected, onSelect }: MarksProps) {
  if (draft.length === 0) return null;
  const turning = draft[selected];
  const change = (index: number, time: string) => {
    onChange(draft.map((other, at) => (at === index ? { ...other, time } : other)));
  };
  return (
    <>
      <ListGroup title="Sus marcas">
        {draft.map((entry, index) => (
          <TimeField
            key={`${entry.type}-${entry.markId ?? "new"}`}
            first={index === 0}
            label={MARK_NAMES[entry.type]}
            was={entry.was}
            value={entry.time}
            usual={USUAL_HOURS[entry.type]}
            selected={index === selected}
            onSelect={() => {
              onSelect(index);
            }}
            onChange={(time) => {
              change(index, time);
            }}
          />
        ))}
      </ListGroup>
      {/* iPhone: one wheel under the list turns the hour of the row that is chosen (Android opens its clock from the row). */}
      {Platform.OS === "android" || turning === undefined ? null : (
        <TimeWheel label={MARK_NAMES[turning.type]} value={turning.time} usual={USUAL_HOURS[turning.type]} onChange={(time) => {
          change(selected, time);
        }} />
      )}
    </>
  );
}

function Outcome({ problem, line }: { problem: string | null; line: string | null }) {
  const theme = useTheme();
  if (problem !== null) return <Note kind="warn">{problem}</Note>;
  if (line === null) return null;
  return <Text style={[styles.line, { color: theme.ink }]}>{`Así quedaría su día: ${line}`}</Text>;
}

function CorrectionForm({ session, week, day }: { session: WorkerSession; week: Week; day: WeekDay }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [opened] = useState(() => proposedDraft(day));
  const [draft, setDraft] = useState(opened);
  const [selected, setSelected] = useState(0);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const [discarded, setDiscarded] = useState<(() => void) | null>(null);
  const navigation = useNavigation();
  const touched = reason.trim() !== "" || JSON.stringify(draft) !== JSON.stringify(opened);
  // Closing with something written asks first, whether by «Cancelar», the swipe down or Android's back. Once discarded, the
  // guard is lifted first and the close runs after: run at once, it would meet the guard again and ask again.
  usePreventRemove(touched && !sent && discarded === null, ({ data }) => {
    setLeaving(() => () => {
      navigation.dispatch(data.action);
    });
  });
  useEffect(() => {
    if (sent) router.back();
  }, [sent]);
  useEffect(() => {
    discarded?.();
  }, [discarded]);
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
      setSent(true);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.fill}>
    <Sheet
      title={`Corregir ${fullDay(day.date)}`}
      onClose={() => {
        router.back();
      }}
      action={{ label: "Enviar", accessibilityLabel: "Enviar a RH", disabled: !ready, onPress: () => void send() }}
    >
      <Text style={[styles.line, { color: theme.ink2 }]}>{`Como quedó: ${dayLine(day)}`}</Text>
      <Marks draft={draft} onChange={setDraft} selected={selected} onSelect={setSelected} />
      <View style={styles.adds}>
        {missingMarks(draft).map((which) => (
          <Button key={which} kind="secondary" title={ADD[which]} onPress={() => {
            const next = withMark(draft, which, day.scheduledMinutes);
            setDraft(next);
            setSelected(next.findIndex((entry) => entry.markId === null && !draft.includes(entry)));
          }} />
        ))}
      </View>
      <Outcome problem={problem} line={changes.length > 0 ? draftLine(draft) : null} />
      <ReasonField value={reason} onChange={setReason} min={MIN_REASON} max={500} placeholder="Por ejemplo: el checador no leyó mi gafete al llegar." />
      {notice !== null ? <Note kind="warn">{notice}</Note> : null}
      <Text style={[styles.hint, { color: theme.ink2 }]}>RH la revisa. En Semana verá si la aprueba o la rechaza.</Text>
    </Sheet>
    {leaving === null ? null : (
      <Dialog
        title="¿Descartar la corrección?"
        body="Lo que escribió no se envía a RH."
        buttons={[
          { label: "Seguir corrigiendo", onPress: () => { setLeaving(null); } },
          { label: "Descartar", danger: true, primary: true, onPress: () => { setDiscarded(() => leaving); setLeaving(null); } },
        ]}
      />
    )}
    </View>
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
  fill: { flex: 1 },
  line: { fontSize: 16, fontWeight: "400" },
  adds: { gap: 10 },
  box: { fontSize: 15, fontWeight: "500", padding: 12, borderRadius: 16, overflow: "hidden" },
  hint: { fontSize: 14, fontWeight: "400", textAlign: "center" },
});
