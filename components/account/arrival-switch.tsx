import { useEffect, useState } from "react";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";

import { type ArrivalTurn, arrivalOn, turnArrival } from "../../lib/arrival";
import { Toggle } from "../../lib/components/Toggle";
import { errorMessage } from "../../lib/error-messages";
import { fetchPunch } from "../../lib/punch";
import { MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

const NOTES: Record<ArrivalTurn, string | null> = {
  on: "Le avisamos al llegar a su centro, una vez al día. Su ubicación no sale del teléfono.",
  off: null,
  denied: "Para avisarle al llegar, permita la ubicación «Siempre» para Humetría en Ajustes.",
  no_zones: "Su centro aún no tiene zonas en el mapa: no hay dónde avisarle.",
};

/*
 * Google Play asks, before the system's prompt for the location always, a notice in the normal use of the app that says the
 * location is used with the app closed and for what. Declined, nothing is asked of the system. Android only: App Review
 * 5.1.1(iv) rejects, on iPhone, a screen before the system's prompt with a way to decline or words that steer the answer, so
 * there the system's own prompt, with its purpose string, says it.
 */
const DISCLOSURE =
  "Humetría usa su ubicación aunque la app esté cerrada o no la esté usando, solo para avisarle cuando llega a su centro de trabajo y recordarle marcar su entrada. Esa ubicación no sale del teléfono ni la recibe su empresa. En el siguiente paso, permita la ubicación todo el tiempo.";

function disclosed(): Promise<boolean> {
  if (Platform.OS !== "android") return Promise.resolve(true);
  return new Promise((resolve) => {
    const answer = (accepted: boolean) => () => {
      resolve(accepted);
    };
    Alert.alert("Recordarme marcar al llegar", DISCLOSURE, [
      { text: "Ahora no", style: "cancel", onPress: answer(false) },
      { text: "Continuar", onPress: answer(true) },
    ]);
  });
}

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
    if (value && !(await disclosed())) return;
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
      <Toggle label="Recordarme marcar al llegar" value={on} disabled={busy} onChange={(value) => void change(value)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH_TARGET + 12, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  text: { flex: 1, gap: 4 },
  title: { fontSize: 17, fontWeight: "400" },
  note: { fontSize: 14, fontWeight: "400", lineHeight: 20 },
});
