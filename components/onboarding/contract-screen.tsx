import { useQuery, useQueryClient } from "@tanstack/react-query";
import { NotificationFeedbackType, notificationAsync } from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useOnboarding } from "../../hooks/use-onboarding";
import { useSession } from "../../hooks/use-session";
import { openActa } from "../../lib/actas";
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
import { ReceiptSigner } from "./receipt-signer";

type SignRef = { kind: string; reference: string };

function back() {
  router.back();
}

type SignedActa = { id: string; folio: string };

function Signed({ session, acta, signedAt }: { session: WorkerSession | null; acta: SignedActa | null; signedAt: string | null }) {
  const theme = useTheme();
  const setSession = useSession((state) => state.setSession);
  const [failure, setFailure] = useState<string | null>(null);

  function view(shown: SignedActa) {
    if (session === null) return;
    setFailure(null);
    openActa(session, shown, setSession).catch((error: unknown) => { setFailure(errorMessage(error)); });
  }

  return (
    <Screen title="Contrato firmado" onBack={back}>
      <View style={styles.signed}>
        <Icon name={ICONS.check} color={theme.primary} size={56} />
        {acta === null ? null : <Text style={[styles.folio, { color: theme.foreground }]}>{`Acta ${acta.folio}`}</Text>}
        {signedAt === null ? null : <Text style={[styles.body, { color: theme.mutedForeground }]}>{`Firmó que lo recibió el ${fullDate(new Date(signedAt), "America/Mexico_City")}.`}</Text>}
        {signedAt === null ? <Text style={[styles.body, { color: theme.mutedForeground }]}>Su acta queda en «Mis firmas», en Cuenta.</Text> : null}
        {acta === null ? null : <Button kind="plain" title="Ver el acta" onPress={() => { view(acta); }} />}
        {failure === null ? null : <Text accessibilityRole="alert" style={[styles.note, { color: theme.warningForeground }]}>{failure}</Text>}
      </View>
    </Screen>
  );
}

function ContractSigning({ session, sign }: { session: WorkerSession; sign: SignRef }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const setSession = useSession((state) => state.setSession);
  const read = useQuery({ queryKey: ["sign", session.slug, sign.reference], queryFn: () => readSign(session, sign, setSession), retry: false });
  const [acta, setActa] = useState<SignedActa | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function receive(stroke: Stroke | null) {
    setBusy(true);
    setNotice(null);
    try {
      const result = await signDocument(session, sign, stroke);
      if (result.kind === "changed") {
        await read.refetch();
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

  if (acta !== null) return <Signed session={session} acta={acta} signedAt={null} />;
  if (read.data === undefined) return <LoadState error={read.error} onRetry={() => void read.refetch()} />;
  if (read.data.kind === "signed") return <Signed session={session} acta={{ id: read.data.acta, folio: read.data.folio }} signedAt={read.data.signedAt} />;

  return (
    <Screen title={read.data.title} onBack={back}>
      {notice === null ? null : <Text accessibilityRole="alert" style={[styles.notice, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text>}
      <Text style={[styles.body, { color: theme.foreground }]}>{read.data.text}</Text>
      <View style={[styles.panel, { backgroundColor: theme.card }]}>
        <Text style={[styles.note, { color: theme.mutedForeground }]}>Este acuse no sustituye su firma en papel.</Text>
        <ReceiptSigner key={read.dataUpdatedAt} busy={busy} onSign={(stroke) => void receive(stroke)} />
      </View>
    </Screen>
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
  if (sheet?.acknowledged === true) return <Signed session={session} acta={null} signedAt={null} />;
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
  notice: { fontSize: 15, fontFamily: fonts.medium, padding: 12, borderRadius: 16, overflow: "hidden" },
  panel: { padding: spacing.md, borderRadius: 24, gap: spacing.sm },
  signed: { alignItems: "center", gap: spacing.md },
});
