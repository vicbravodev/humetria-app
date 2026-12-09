import { useQuery, useQueryClient } from "@tanstack/react-query";
import { NotificationFeedbackType, notificationAsync } from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useActa } from "../../hooks/use-acta";
import { useOnboarding } from "../../hooks/use-onboarding";
import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { fullDate } from "../../lib/day";
import { errorMessage } from "../../lib/error-messages";
import { readSign, signDocument } from "../../lib/onboarding";
import type { Stroke } from "../../lib/stroke";
import { fonts, spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";
import { useBrand } from "../../hooks/use-brand";
import { useTurnable } from "../../hooks/use-turnable";
import { agreementSections } from "../../lib/agreement-sections";
import { Note } from "../../lib/components/Note";
import type { PadDrawing } from "../../lib/components/SignaturePad";
import { toStroke } from "../../lib/stroke";
import { AgreementPaper } from "../agreement/agreement-paper";
import { KeyOnly } from "../agreement/key-only";
import { TraceSheet } from "../agreement/trace-sheet";

type SignRef = { kind: string; reference: string };

function back() {
  router.back();
}

type SignedActa = { id: string; folio: string };

function Signed({ acta, signedAt }: { acta: SignedActa | null; signedAt: string | null }) {
  const theme = useTheme();
  const view = useActa();

  return (
    <Screen title="Contrato firmado" onBack={back}>
      <View style={styles.signed}>
        <Icon name={ICONS.check} color={theme.primary} size={56} />
        {acta === null ? null : <Text style={[styles.folio, { color: theme.foreground }]}>{`Acta ${acta.folio}`}</Text>}
        {signedAt === null ? null : <Text style={[styles.body, { color: theme.mutedForeground }]}>{`Firmó que lo recibió el ${fullDate(new Date(signedAt), "America/Mexico_City")}.`}</Text>}
        {signedAt === null ? <Text style={[styles.body, { color: theme.mutedForeground }]}>Su acta queda en «Mis firmas», en Cuenta.</Text> : null}
        {acta === null ? null : <Button kind="plain" title={view.title} disabled={view.opening} onPress={() => { view.open(acta); }} />}
        {view.failure === null ? null : <Text accessibilityRole="alert" style={[styles.note, { color: theme.warningForeground }]}>{view.failure}</Text>}
      </View>
    </Screen>
  );
}

type Step = "read" | "trace" | "no_trace";

const EMPTY: PadDrawing = { lines: [], width: 0, height: 0 };

function ContractSigning({ session, sign }: { session: WorkerSession; sign: SignRef }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const setSession = useSession((state) => state.setSession);
  const company = useBrand((state) => state.company);
  const read = useQuery({ queryKey: ["sign", session.slug, sign.reference], queryFn: () => readSign(session, sign, setSession), retry: false });
  const [acta, setActa] = useState<SignedActa | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step>("read");
  const [drawing, setDrawing] = useState<PadDrawing>(EMPTY);
  const stroke = toStroke(drawing.lines, drawing.width, drawing.height);
  useTurnable(step === "trace");

  async function receive(signature: Stroke | null) {
    setBusy(true);
    setNotice(null);
    try {
      const result = await signDocument(session, sign, signature);
      if (result.kind === "changed") {
        await read.refetch();
        setStep("read");
        setDrawing(EMPTY);
        setNotice("El contrato cambió. Léalo de nuevo antes de firmar.");
        return;
      }
      void notificationAsync(NotificationFeedbackType.Success);
      void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
      setActa({ id: result.acta, folio: result.folio });
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (acta !== null) return <Signed acta={acta} signedAt={null} />;
  if (read.data === undefined) return <LoadState error={read.error} onRetry={() => void read.refetch()} />;
  if (read.data.kind === "signed") return <Signed acta={{ id: read.data.acta, folio: read.data.folio }} signedAt={read.data.signedAt} />;

  return (
    <View style={styles.page}>
      <Screen title="Su contrato" subtitle={read.data.title} onBack={back}>
        {notice === null ? null : <Note kind="warn">{notice}</Note>}
        <AgreementPaper company={company} version="Para su acuse" sections={agreementSections(read.data.text)} />
        <Note kind="info" icon="document">
          <Text style={[styles.noteText, { color: theme.onSoft }]}>
            Firma que <Text style={styles.strong}>lo recibió</Text>. Este acuse no sustituye su firma en papel.
          </Text>
        </Note>
      </Screen>
      <View style={[styles.foot, { bottom: insets.bottom + (Platform.OS === "android" ? 16 : 8), left: 20, right: 20 }]}>
        <Button title="Firmar que lo recibí" icon={ICONS.signature} onPress={() => { setStep("trace"); }} />
        <Text style={[styles.caption, { color: theme.ink2 }]}>Con trazo o solo con su llave, como el acuerdo.</Text>
      </View>
      {step === "trace" ? (
        <TraceSheet
          drawing={drawing}
          onChange={setDrawing}
          signer={`${session.name} · ${fullDate(new Date(), "America/Mexico_City")}`}
          canSign={stroke !== null && !busy}
          onClear={() => { setDrawing(EMPTY); }}
          onNoTrace={() => { setStep("no_trace"); }}
          onSign={() => void receive(stroke)}
        />
      ) : null}
      {step === "no_trace" ? <KeyOnly name={session.name} busy={busy} onSign={() => void receive(null)} onTrace={() => { setStep("trace"); }} /> : null}
    </View>
  );
}

/** «Su contrato»: read whole, then the receipt signed with a stroke (or the key alone); its acta once signed. */
export default function ContractScreen() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useOnboarding(session);

  if (session === null || data === undefined) return <LoadState error={error} onRetry={() => void refetch()} />;
  const sheet = data.contractSheet;
  if (sheet?.sign != null) return <ContractSigning session={session} sign={sheet.sign} />;
  if (sheet?.acknowledged === true) return <Signed acta={null} signedAt={null} />;
  return (
    <Screen title="Su contrato" onBack={back}>
      <Text style={[styles.body, { color: theme.mutedForeground }]}>Recursos Humanos está preparando su contrato. Le avisamos cuando pueda leerlo.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  folio: { fontSize: 20, fontFamily: fonts.semibold },
  body: { fontSize: 17, lineHeight: 25, fontFamily: fonts.regular },
  note: { fontSize: 15, fontFamily: fonts.medium },
  page: { flex: 1 },
  noteText: { flex: 1, fontSize: 15, lineHeight: 20 },
  strong: { fontWeight: "700" },
  foot: { position: "absolute", gap: 6 },
  caption: { fontSize: 13, lineHeight: 18, textAlign: "center" },
  signed: { alignItems: "center", gap: spacing.md },
});
