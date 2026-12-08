import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { useSession } from "../../hooks/use-session";
import { useWeek } from "../../hooks/use-week";
import { Button } from "../../lib/components/Button";
import { LoadState } from "../../lib/components/LoadState";
import { ReasonField } from "../../lib/components/ReasonField";
import { Sheet } from "../../lib/components/Sheet";
import { durationLabel } from "../../lib/day";
import { errorMessage } from "../../lib/error-messages";
import { fonts, useTheme } from "../../lib/tokens";
import { answerWeek, rangeLabel, type Week } from "../../lib/week";
import { WEEK_REFUSALS } from "../../lib/week-words";
import type { WorkerSession } from "../../types/worker";

const MIN_REASON = 10;

function DisputeForm({ session, week }: { session: WorkerSession; week: Week }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const key = ["week", session.slug, session.token, week.week.start];

  async function send() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await answerWeek(session.slug, session.token, week, { answer: "dispute", reason: reason.trim() });
      if (result.week !== null) queryClient.setQueryData(key, result.week);
      if (result.kind === "refused") {
        setNotice(WEEK_REFUSALS[result.reason] ?? "No se pudo enviar. Intente de nuevo.");
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["week"], predicate: (query) => query.queryKey[3] !== week.week.start });
      router.back();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const total = durationLabel(week.summary.ordinaryMinutes + week.summary.overtimeMinutes);
  return (
    <Sheet title="No estoy de acuerdo" onClose={() => {
      router.back();
    }}>
      <Text style={[styles.range, { color: theme.foreground }]}>{rangeLabel(week.week)}</Text>
      <Text style={[styles.body, { color: theme.mutedForeground }]}>{`Su semana suma ${total}. Diga a RH qué no está bien: lo verá junto con su semana.`}</Text>
      <ReasonField value={reason} onChange={setReason} min={MIN_REASON} max={1000} placeholder="Por ejemplo: el jueves salí a las 20:00 y no aparece." />
      {notice !== null ? <Text accessibilityRole="alert" style={[styles.box, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text> : null}
      <Button title="Enviar a RH" disabled={busy || reason.trim().length < MIN_REASON} onPress={() => void send()} />
      <Text style={[styles.hint, { color: theme.mutedForeground }]}>Si una marca está mal, también puede corregir ese día.</Text>
    </Sheet>
  );
}

/** «No estoy de acuerdo»: the week read, disputed with a reason and signed by the phone. */
export default function DisputeScreen() {
  const session = useSession((state) => state.session);
  const { start } = useLocalSearchParams<{ start: string }>();
  const { data, error, refetch } = useWeek(session, start);

  if (session === null || data === undefined) return <LoadState error={error} onRetry={() => void refetch()} />;
  return <DisputeForm session={session} week={data} />;
}

const styles = StyleSheet.create({
  range: { fontSize: 22, fontFamily: fonts.semibold },
  body: { fontSize: 16, fontFamily: fonts.regular, lineHeight: 22 },
  box: { fontSize: 15, fontFamily: fonts.medium, padding: 12, borderRadius: 16, overflow: "hidden" },
  hint: { fontSize: 14, fontFamily: fonts.regular, textAlign: "center" },
});
