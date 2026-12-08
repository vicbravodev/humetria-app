import { useQueryClient } from "@tanstack/react-query";
import { NotificationFeedbackType, notificationAsync } from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePunch } from "../../hooks/use-punch";
import { useTurnable } from "../../hooks/use-turnable";
import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { LoadState } from "../../lib/components/LoadState";
import { errorMessage } from "../../lib/error-messages";
import { signAgreement } from "../../lib/mark-flow";
import type { Agreement } from "../../lib/punch";
import { toStroke } from "../../lib/stroke";
import { fonts, spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";
import { type PadDrawing, SignaturePad } from "../../lib/components/SignaturePad";

type Step = "read" | "trace" | "no_trace" | "signed";

const EMPTY: PadDrawing = { lines: [], width: 0, height: 0 };

function useSigning(session: WorkerSession, initial: Agreement) {
  const queryClient = useQueryClient();
  const [agreement, setAgreement] = useState(initial);
  const [step, setStep] = useState<Step>("read");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sign(drawing: PadDrawing | null) {
    setBusy(true);
    setNotice(null);
    try {
      const stroke = drawing === null ? null : toStroke(drawing.lines, drawing.width, drawing.height);
      const result = await signAgreement(session.slug, session.token, agreement.version, stroke);
      if (result.kind === "outdated") {
        setAgreement(result.agreement);
        setStep("read");
        setNotice("El acuerdo cambió. Léalo de nuevo antes de firmar.");
        return;
      }
      void notificationAsync(NotificationFeedbackType.Success);
      await queryClient.invalidateQueries({ queryKey: ["punch"] });
      setStep("signed");
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return { agreement, step, setStep, notice, busy, sign };
}

function Signing({ session, initial }: { session: WorkerSession; initial: Agreement }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { agreement, step, setStep, notice, busy, sign } = useSigning(session, initial);
  const [drawing, setDrawing] = useState<PadDrawing>(EMPTY);
  const drawn = toStroke(drawing.lines, drawing.width, drawing.height) !== null;
  useTurnable(step === "trace");

  if (step === "signed") {
    return (
      <View style={[styles.signed, { backgroundColor: theme.background, paddingTop: insets.top + spacing.xl }]}>
        <Icon name={ICONS.check} color={theme.primary} size={64} />
        <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>Acuerdo firmado</Text>
        <Text style={[styles.body, { color: theme.mutedForeground, textAlign: "center" }]}>
          Su acta queda en «Mis documentos firmados». Ya puede marcar.
        </Text>
        <Button title="Ir a marcar" onPress={() => {
          router.back();
        }} />
      </View>
    );
  }

  return (
    <View style={[styles.page, { backgroundColor: Platform.OS === "android" ? theme.surface : theme.background }]}>
      <ScrollView contentContainerStyle={[styles.text, { paddingTop: insets.top + spacing.md }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>Acuerdo de registro electrónico</Text>
        {notice !== null ? <Text accessibilityRole="alert" style={[styles.notice, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text> : null}
        <Text style={[styles.body, { color: theme.foreground }]}>{agreement.body}</Text>
      </ScrollView>
      <View style={[styles.bottom, { backgroundColor: theme.card, paddingBottom: insets.bottom + spacing.md }]}>
        {step === "read" ? <Button title="Firmar el acuerdo" onPress={() => {
          setStep("trace");
        }} /> : null}
        {step === "trace" ? (
          <>
            <Text style={[styles.sheetTitle, { color: theme.foreground }]}>Trace su firma</Text>
            <SignaturePad drawing={drawing} onChange={setDrawing} />
            <View style={styles.row}>
              <View style={styles.half}><Button title="Borrar" kind="plain" onPress={() => {
                setDrawing(EMPTY);
              }} /></View>
              <View style={styles.half}><Button title="Firmar" disabled={!drawn || busy} onPress={() => void sign(drawing)} /></View>
            </View>
            <Button title="No puedo trazar" kind="plain" onPress={() => {
              setStep("no_trace");
            }} />
          </>
        ) : null}
        {step === "no_trace" ? (
          <>
            <Text style={[styles.body, { color: theme.foreground }]}>Firmará solo con la llave de este teléfono. Su acta dirá que no trazó.</Text>
            <Button title="Firmar con mi llave" disabled={busy} onPress={() => void sign(null)} />
            <Button title="Prefiero trazar" kind="plain" onPress={() => {
              setStep("trace");
            }} />
          </>
        ) : null}
      </View>
    </View>
  );
}

/** The agreement, read whole and signed with a stroke (or with the key alone) before the first mark. */
export default function AgreementScreen() {
  const session = useSession((state) => state.session);
  const { data, error, refetch } = usePunch(session);
  const nothingToSign = data !== undefined && data.agreement === null;

  useEffect(() => {
    if (nothingToSign) router.back();
  }, [nothingToSign]);

  if (session === null || nothingToSign) return null;
  if (data?.agreement == null) return <LoadState error={error} onRetry={() => void refetch()} />;
  return <Signing session={session} initial={data.agreement} />;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  text: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: 26, lineHeight: 32, fontFamily: fonts.semibold },
  body: { fontSize: 17, lineHeight: 25, fontFamily: fonts.regular },
  notice: { fontSize: 15, fontFamily: fonts.medium, padding: 12, borderRadius: 16, overflow: "hidden" },
  bottom: { padding: spacing.md, gap: spacing.sm, borderTopLeftRadius: 32, borderTopRightRadius: 32 },
  sheetTitle: { fontSize: 20, fontFamily: fonts.semibold },
  row: { flexDirection: "row", gap: spacing.sm },
  half: { flex: 1 },
  signed: { flex: 1, alignItems: "center", gap: spacing.md, padding: spacing.lg },
});
