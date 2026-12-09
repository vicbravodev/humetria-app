import { useQueryClient } from "@tanstack/react-query";
import { NotificationFeedbackType, notificationAsync } from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { useHome } from "../../hooks/use-home";
import { usePunch } from "../../hooks/use-punch";
import { useTurnable } from "../../hooks/use-turnable";
import { useActa } from "../../hooks/use-acta";
import { useSession } from "../../hooks/use-session";
import { agreementSections } from "../../lib/agreement-sections";
import { LoadState } from "../../lib/components/LoadState";
import { errorMessage } from "../../lib/error-messages";
import { signAgreement } from "../../lib/mark-flow";
import type { Agreement, SignedActa } from "../../lib/punch";
import { toStroke } from "../../lib/stroke";
import { fullDate, stampParts } from "../../lib/day";
import type { HomeCompany, WorkerSession } from "../../types/worker";
import type { PadDrawing } from "../../lib/components/SignaturePad";
import { AgreementRead } from "./agreement-read";
import { AgreementSigned } from "./agreement-signed";
import { KeyOnly } from "./key-only";
import { TraceSheet } from "./trace-sheet";

type Step = "read" | "trace" | "no_trace" | "signed";

const EMPTY: PadDrawing = { lines: [], width: 0, height: 0 };

function useSigning(session: WorkerSession, initial: Agreement) {
  const queryClient = useQueryClient();
  const [agreement, setAgreement] = useState(initial);
  const [step, setStep] = useState<Step>("read");
  const [notice, setNotice] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signed, setSigned] = useState<{ at: Date; traced: boolean; acta: SignedActa | null } | null>(null);

  async function sign(drawing: PadDrawing | null) {
    setBusy(true);
    setNotice(null);
    setChanged(false);
    try {
      const stroke = drawing === null ? null : toStroke(drawing.lines, drawing.width, drawing.height);
      const result = await signAgreement(session.slug, session.token, agreement.version, stroke);
      if (result.kind === "outdated") {
        setAgreement(result.agreement);
        setStep("read");
        setChanged(true);
        return;
      }
      void notificationAsync(NotificationFeedbackType.Success);
      setSigned({ at: new Date(), traced: stroke !== null, acta: result.kind === "accepted" ? result.acta : null });
      await queryClient.invalidateQueries({ queryKey: ["punch"] });
      setStep("signed");
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return { agreement, step, setStep, notice, changed, busy, sign, signed };
}

interface SigningProps {
  session: WorkerSession;
  initial: Agreement;
  company: HomeCompany | null;
  now: string;
  timezone: string;
}

function Signing({ session, initial, company, now, timezone }: SigningProps) {
  const { agreement, step, setStep, notice, changed, busy, sign, signed } = useSigning(session, initial);
  const acta = useActa();
  const [drawing, setDrawing] = useState<PadDrawing>(EMPTY);
  const drawn = toStroke(drawing.lines, drawing.width, drawing.height) !== null;
  useTurnable(step === "trace");

  if (step === "signed" && signed !== null) {
    const parts = stampParts(signed.at, timezone);
    return (
      <AgreementSigned
        time={parts.time}
        date={parts.date}
        company={company?.name ?? null}
        signedAt={`${parts.date} · ${parts.time}`}
        traced={signed.traced}
        folio={signed.acta?.folio ?? null}
        failure={acta.failure}
        actaTitle={acta.title}
        opening={acta.opening}
        onMark={() => {
          router.back();
        }}
        onActa={() => {
          if (signed.acta !== null) acta.open(signed.acta);
        }}
      />
    );
  }
  return (
    <View style={styles.page}>
      <AgreementRead company={company} version={agreement.version} sections={agreementSections(agreement.body)} changed={changed} notice={notice} step={step === "read" ? 1 : 2} onBack={() => {
        router.back();
      }} onSign={() => {
        setStep("trace");
      }} />
      {step === "trace" ? (
        <TraceSheet
          drawing={drawing}
          onChange={setDrawing}
          signer={`${session.name} · ${fullDate(new Date(now), timezone)}`}
          canSign={drawn && !busy}
          onClear={() => {
            setDrawing(EMPTY);
          }}
          onNoTrace={() => {
            setStep("no_trace");
          }}
          onSign={() => void sign(drawing)}
        />
      ) : null}
      {step === "no_trace" ? (
        <KeyOnly name={session.name} busy={busy} onSign={() => void sign(null)} onTrace={() => {
          setStep("trace");
        }} />
      ) : null}
    </View>
  );
}

/** The agreement, read whole and signed with a stroke (or with the key alone) before the first mark. */
export default function AgreementScreen() {
  const session = useSession((state) => state.session);
  const { data, error, refetch } = usePunch(session);
  const home = useHome(session);
  const nothingToSign = data !== undefined && data.agreement === null;

  useEffect(() => {
    if (nothingToSign) router.back();
  }, [nothingToSign]);

  if (session === null || nothingToSign) return null;
  if (data?.agreement == null) return <LoadState error={error} onRetry={() => void refetch()} />;
  return <Signing session={session} initial={data.agreement} company={home.data?.company ?? null} now={data.now} timezone={data.timezone} />;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
});
