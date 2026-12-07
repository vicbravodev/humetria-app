import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { QrScanner } from "../../components/attendance/QrScanner";
import { usePunch } from "../../hooks/use-punch";
import { useSession } from "../../hooks/use-session";
import { BodyText } from "../../lib/components/BodyText";
import { Card } from "../../lib/components/Card";
import { Label } from "../../lib/components/Label";
import { PrimaryButton } from "../../lib/components/PrimaryButton";
import { errorMessage } from "../../lib/error-messages";
import { currentPosition, signAgreement, takeMark } from "../../lib/mark-flow";
import { doneMessage, refusalMessage } from "../../lib/mark-messages";
import type { Agreement, PunchMark, PunchScreen } from "../../lib/punch";
import { qrCodeFrom } from "../../lib/punch";
import { fonts, spacing, useTheme } from "../../lib/tokens";
import type { NextMark, WorkerSession } from "../../types/worker";

const BUTTONS: Record<NextMark, string> = {
  start: "Marcar entrada",
  break_start: "Salir a comer",
  break_end: "Regresar de comer",
  end: "Marcar salida",
};

const NAMES: Record<NextMark, string> = {
  start: "Entrada",
  break_start: "Salida a comer",
  break_end: "Regreso de comer",
  end: "Salida",
};

const QR_PROBLEMS = {
  other_company: "Este código es de otra empresa. Escanee el de la pantalla de su centro.",
  not_a_code: "Ese no es el código de la pantalla de un centro. Escanee el de su centro.",
};

function markLine(mark: PunchMark): string {
  return `${NAMES[mark.type]} · ${mark.time}${mark.clock === null ? "" : ` (hora de ${mark.clock})`}`;
}

function AgreementCard({ agreement, onSign, busy }: { agreement: Agreement; onSign: () => void; busy: boolean }) {
  return (
    <Card>
      <Label>Acuerdo de registro electrónico</Label>
      <BodyText>Antes de su primera marca, lea y firme el acuerdo con su empresa.</BodyText>
      <BodyText>{agreement.body}</BodyText>
      <PrimaryButton title="Acepto y firmo el acuerdo" onPress={onSign} disabled={busy} />
    </Card>
  );
}

function DayCard({ screen }: { screen: PunchScreen }) {
  const theme = useTheme();

  return (
    <Card>
      <Label>Su centro</Label>
      <Text style={[styles.center, { color: theme.foreground }]}>{screen.center ?? "Sin centro asignado"}</Text>
      {screen.marks.length === 0 ? (
        <BodyText muted>Aún no marca hoy.</BodyText>
      ) : (
        screen.marks.map((mark) => <BodyText key={`${mark.date}-${mark.time}-${mark.type}`}>{markLine(mark)}</BodyText>)
      )}
    </Card>
  );
}

function useMarking(session: WorkerSession, screen: PunchScreen | undefined, refresh: () => void) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<string>) {
    setBusy(true);
    try {
      setMessage(await work());
    } catch (error: unknown) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
      refresh();
    }
  }

  function mark(type: NextMark, qr: string | null) {
    void run(async () => {
      // A remote person is asked for no position: the server would drop it.
      const position = screen?.mode === "remote" ? null : await currentPosition();
      const result = await takeMark({ slug: session.slug, token: session.token, type, qr, position });
      return result.ok ? doneMessage(result.marks, result.flag) : refusalMessage(result.reason, result.center);
    });
  }

  function sign(agreement: Agreement) {
    void run(async () => {
      const step = await signAgreement(session.slug, session.token, agreement.version);
      return step.kind === "outdated" ? "El acuerdo cambió. Léalo de nuevo antes de firmar." : "Listo: firmó el acuerdo. Ya puede marcar.";
    });
  }

  return { message, setMessage, busy, mark, sign };
}

function MarkScreen({ session }: { session: WorkerSession }) {
  const theme = useTheme();
  const { data, error, refetch } = usePunch(session);
  const { message, setMessage, busy, mark, sign } = useMarking(session, data, () => void refetch());
  const [scanning, setScanning] = useState<NextMark | null>(null);

  if (data === undefined) {
    return (
      <View style={[styles.status, { backgroundColor: theme.background }]}>
        {error === null ? <BodyText muted>Cargando…</BodyText> : <BodyText>{errorMessage(error)}</BodyText>}
      </View>
    );
  }

  function press(type: NextMark) {
    setMessage(null);
    if (data !== undefined && data.mode === "onsite" && data.qrTypes.includes(type)) setScanning(type);
    else mark(type, null);
  }

  function scanned(type: NextMark, value: string) {
    setScanning(null);
    const reading = qrCodeFrom(value, session.slug);
    if (reading.ok) mark(type, reading.code);
    else setMessage(QR_PROBLEMS[reading.reason]);
  }

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.container}>
      <DayCard screen={data} />
      {message === null ? null : <BodyText>{message}</BodyText>}
      {scanning !== null ? (
        <QrScanner
          onScanned={(value) => {
            scanned(scanning, value);
          }}
          onCancel={() => {
            setScanning(null);
          }}
        />
      ) : data.agreement !== null ? (
        <AgreementCard agreement={data.agreement} busy={busy} onSign={() => {
          if (data.agreement !== null) sign(data.agreement);
        }} />
      ) : (
        data.next.map((type) => <PrimaryButton key={type} title={BUTTONS[type]} disabled={busy} onPress={() => {
          press(type);
        }} />)
      )}
    </ScrollView>
  );
}

export default function Mark() {
  const session = useSession((state) => state.session);
  return session === null ? null : <MarkScreen session={session} />;
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md },
  status: { flex: 1, justifyContent: "center", padding: spacing.lg },
  center: { fontSize: 20, fontFamily: fonts.semibold },
});
