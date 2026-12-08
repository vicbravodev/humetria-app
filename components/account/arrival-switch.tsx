import { useEffect, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

import { type ArrivalTurn, arrivalOn, turnArrival } from "../../lib/arrival";
import { errorMessage } from "../../lib/error-messages";
import { fetchPunch } from "../../lib/punch";
import { fonts, MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

const NOTES: Record<ArrivalTurn, string | null> = {
  on: "Le avisamos al llegar a su centro, una vez al día. Su ubicación no sale del teléfono.",
  off: null,
  denied: "Para avisarle al llegar, permita la ubicación «Siempre» para Humetría en Ajustes.",
  no_zones: "Su centro aún no tiene zonas en el mapa: no hay dónde avisarle.",
};

/** «Recordarme marcar al llegar»: off until the person turns it on, since it needs the location always. */
export function ArrivalSwitch({ session }: { session: WorkerSession }) {
  const theme = useTheme();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    void arrivalOn(session.slug).then(setOn);
  }, [session.slug]);

  async function change(value: boolean) {
    setBusy(true);
    setFailure(null);
    try {
      const zones = value ? (await fetchPunch(session.slug, session.token)).zones : [];
      const turned = await turnArrival(session.slug, value, zones);
      setOn(turned === "on");
      setNote(NOTES[turned]);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  // The note goes under the title, beside the switch: the switch stays centered on the whole row, as Settings does.
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={[styles.title, { color: theme.foreground }]}>Recordarme marcar al llegar</Text>
        {note === null ? null : <Text style={[styles.note, { color: theme.mutedForeground }]}>{note}</Text>}
        {failure === null ? null : <Text accessibilityRole="alert" style={[styles.note, { color: theme.danger }]}>{failure}</Text>}
      </View>
      <Switch accessibilityLabel="Recordarme marcar al llegar" value={on} disabled={busy} trackColor={{ true: theme.primary }} onValueChange={(value) => void change(value)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH_TARGET + 12, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  text: { flex: 1, gap: 4 },
  title: { fontSize: 17, fontFamily: fonts.regular },
  note: { fontSize: 14, fontFamily: fonts.regular, lineHeight: 20 },
});
