import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { useHome } from "../../hooks/use-home";
import { useMarkFlow } from "../../hooks/use-mark-flow";
import { usePunch } from "../../hooks/use-punch";
import { refreshArrival } from "../../lib/arrival";
import { useFlash } from "../../lib/flash";
import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { LoadState } from "../../lib/components/LoadState";
import { beforeMarking, type Confirmation } from "../../lib/mark-confirm";
import { useHoursVisible } from "../home/day-band";
import type { PunchScreen } from "../../lib/punch";
import type { HomeData, NextMark, WorkerSession } from "../../types/worker";
import { DoneStep } from "./done-step";
import { ConfirmStep, RefusedStep, UnlocatedStep, VerifyingStep } from "./mark-steps";
import { ScanStep } from "./scan-step";

const TYPES: readonly NextMark[] = ["start", "break_start", "break_end", "end"];


/** «Marcando su …». */
const MARK_WORDS: Record<NextMark, string> = { start: "entrada", break_start: "salida a comer", break_end: "regreso", end: "salida" };

function markType(value: unknown): NextMark | null {
  return TYPES.find((type) => type === value) ?? null;
}

interface FlowProps {
  session: WorkerSession;
  company: string;
  lunchMinutes: number | null;
  type: NextMark;
  punch: PunchScreen;
  confirmation: Confirmation | null;
}

function Flow({ session, company, lunchMinutes, type, punch, confirmation }: FlowProps) {
  const flow = useMarkFlow(session, type, punch, confirmation);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    flow.begin();
  }, [flow]);

  const { phase } = flow;
  if (phase === null) return null;
  if (phase.kind === "scan") {
    return (
      <ScanStep
        markName={MARK_WORDS[type]}
        center={punch.center}
        problem={phase.problem}
        onScanned={flow.scanned}
        onRetry={flow.retryScan}
        onCancel={() => {
          router.back();
        }}
      />
    );
  }

  if (phase.kind === "done") {
    return (
      <DoneStep
        result={phase.result}
        qrRead={punch.qrTypes.includes(type) && punch.mode !== "remote"}
        center={punch.center}
        company={company}
        lunchMinutes={lunchMinutes}
        position={phase.position}
        zones={punch.zones}
        onDone={() => { flow.finish(null); }}
      />
    );
  }

  // The question is the system's dialog over Hoy.
  if (phase.kind === "confirm") {
    return (
      <ConfirmStep confirmation={phase.confirmation} onConfirm={flow.proceed} onCancel={() => {
        router.back();
      }} />
    );
  }

  // Over Hoy, dimmed: the verification and a refusal are sheets at the bottom, as the canvas draws them.
  return (
    <View style={styles.over}>
      <View style={[StyleSheet.absoluteFill, styles.scrim]} />
      {phase.kind === "verifying" ? <VerifyingStep markName={MARK_WORDS[type]} withCode={phase.withCode} location={phase.location} signed={phase.signed} zones={punch.zones} /> : null}
      {phase.kind === "unlocated" ? <UnlocatedStep without={phase.without} onRetry={flow.locateAgain} onWithout={flow.markUnlocated} onBack={flow.leaveUnlocated} /> : null}
      {phase.kind === "refused" ? <RefusedStep message={phase.message} {...(phase.retry ? { onRetry: flow.proceed } : {})} onBack={() => {
        router.back();
      }} /> : null}
    </View>
  );
}

/** Marcar, over Inicio: one mark from the button the person pressed, then back. */
export default function MarkScreen() {
  const { type: param } = useLocalSearchParams();
  const type = markType(param);
  const session = useSession((state) => state.session);
  const punch = usePunch(session);
  const home = useHome(session);

  const unreachable = [punch.error, home.error].some((error) => error instanceof ApiError && error.code === "network_error");
  const flash = useFlash((state) => state.show);
  // The flow works on the day as it was when Marcar opened. Once marked, signing may renew the session (a new token, so both
  // are read again) and the step is no longer next: read live, the stamp gave way to a loader and then «Ese paso ya no toca».
  const [opening, setOpening] = useState<{ punch: PunchScreen; home: HomeData } | null>(null);
  if (opening === null && punch.data !== undefined && home.data !== undefined) setOpening({ punch: punch.data, home: home.data });
  // An old link (a glance not yet refreshed, a notification) can ask for a step the day already took: it is never attempted.
  const notNext = type !== null && opening !== null && !opening.punch.next.includes(type);

  useEffect(() => {
    if (type === null) router.back();
    else if (unreachable) router.replace({ pathname: "/mark-offline", params: { type } });
    else if (notNext) {
      flash({ title: "Ese paso ya no toca.", body: "En Hoy está el siguiente." });
      if (router.canGoBack()) router.back();
      else router.replace("/");
    }
  }, [type, unreachable, notNext, flash]);

  // The question before an early exit says the hours only when Hoy shows them.
  const hoursVisible = useHoursVisible();
  const zones = punch.data?.zones;
  useEffect(() => {
    if (session !== null && zones !== undefined) void refreshArrival(session.slug, zones);
  }, [session, zones]);

  if (type === null || session === null || notNext) return null;
  if (opening === null) {
    return <LoadState error={punch.error ?? home.error} onRetry={() => void Promise.all([punch.refetch(), home.refetch()])} />;
  }

  const day = opening.home.day;
  const confirmation = day === null ? null : beforeMarking(day, type, new Date(opening.home.now), hoursVisible);
  return (
    <Flow
      session={session}
      company={opening.home.company.name}
      lunchMinutes={day?.schedule?.lunchMinutes ?? null}
      type={type}
      punch={opening.punch}
      confirmation={confirmation}
    />
  );
}

const styles = StyleSheet.create({
  over: { flex: 1, justifyContent: "flex-end" },
  scrim: { backgroundColor: "rgba(15,23,22,0.35)" },
});
