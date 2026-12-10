import { useSession } from "./use-session";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";

import { ApiError } from "../lib/api";
import { distanceLabel, nearestZone } from "../lib/geo";
import { errorMessage } from "../lib/error-messages";
import { askLiveDay } from "../lib/live-day";
import { useFlash } from "../lib/flash";
import { failureFeel, stepFeel, successFeel, warningFeel } from "../lib/feel";
import type { Confirmation } from "../lib/mark-confirm";
import { type Locating, locate, takeMark } from "../lib/mark-flow";
import { refusalMessage } from "../lib/mark-messages";
import { type MarkResult, type Position, type PunchScreen, qrCodeFrom } from "../lib/punch";
import type { NextMark, WorkerSession } from "../types/worker";
import { flagReason, useMarkFlags } from "./use-mark-flags";

export type Unlocated = "taken" | "maybe" | "refused";

/** What the server does with no position (MarkPolicyCheck): with zones it needs the code and a policy that allows out of zone. */
function withoutPosition(zones: PunchScreen["zones"], withCode: boolean): Unlocated {
  if (zones.length === 0) return "taken";
  return withCode ? "maybe" : "refused";
}

export type MarkPhase =
  | { kind: "confirm"; confirmation: Confirmation }
  | { kind: "scan"; problem: string | null }
  /** `location`: the search going on, no reading at all, the reading found; null for a remote person (no search). */
  | { kind: "verifying"; withCode: boolean; location: "searching" | "none" | Position | null; signed: boolean }
  /** `without`: whether the server takes the mark with no position (no zones), may take it (zones and the code), or never does. */
  | { kind: "unlocated"; without: Unlocated }
  | { kind: "done"; result: Extract<MarkResult, { ok: true }>; position: Position | null }
  | { kind: "refused"; message: string; retry: boolean };

const QR_PROBLEMS = {
  other_company: "Este código es de otra empresa. Escanee el de la pantalla de su centro.",
  not_a_code: "Ese no es el código de la pantalla de un centro. Escanee el de su centro.",
};

/** A mark the server flagged stays amber on the card of Hoy: its API does not say it, so the phone keeps it. */
function rememberFlag(result: Extract<MarkResult, { ok: true }>, position: Position | null, zones: PunchScreen["zones"]) {
  const reason = flagReason(result.flag);
  const last = result.marks.at(-1);
  if (reason === null || last === undefined) return;
  const near = position === null ? null : nearestZone(position, zones);
  useMarkFlags.getState().remember(last.date, last.type, last.time, { reason, meters: near?.meters ?? null });
}

/** What another try can fix: the place, the reading, the code on the screen. The order of the day cannot. */
const RETRIABLE = new Set(["outside_zone", "accuracy_too_low", "no_location", "qr_required", "qr_invalid", "qr_expired", "qr_other_center"]);

/** «Su teléfono lo ubicó a 556 m de la zona.»: the distance the phone read, before the server's words, when the place was the reason. */
function whereRead(reason: string, position: Position | null, zones: PunchScreen["zones"]): string {
  if (reason !== "outside_zone" && reason !== "accuracy_too_low") return "";
  const near = position === null ? null : nearestZone(position, zones);
  if (near === null || near.inside) return "";
  return `Su teléfono lo ubicó a ${distanceLabel(near.meters)} de la zona. `;
}

/** One mark, step by step: the question when it is easy to get wrong, the center's code, the verification and the result. */
export function useMarkFlow(session: WorkerSession, type: NextMark, punch: PunchScreen, confirmation: Confirmation | null) {
  const queryClient = useQueryClient();
  const flash = useFlash((state) => state.show);
  const needsCode = punch.mode === "onsite" && punch.qrTypes.includes(type);
  const [phase, setPhase] = useState<MarkPhase | null>(null);
  const answer = useRef<(choice: "again" | "without" | "back") => void>(() => undefined);

  /** No position came: the person searches again, as many times as they want, or marks without one. */
  async function whenUnlocated(withCode: boolean, found: Locating): Promise<Position | null> {
    if (found.kind !== "lost") return null;
    warningFeel();
    const choice = await new Promise<"again" | "without" | "back">((resolve) => {
      answer.current = resolve;
      setPhase({ kind: "unlocated", without: withoutPosition(punch.zones, withCode) });
    });
    // Going back leaves as a cancelled verification does: nothing was marked.
    if (choice === "back") throw new ApiError("cancelled", 0);
    const again = choice === "again";
    // The key already signed: only the place is left.
    setPhase({ kind: "verifying", withCode, location: again ? "searching" : "none", signed: true });
    if (!again) return null;
    const next = await locate();
    if (next.kind === "found") {
      stepFeel();
      setPhase({ kind: "verifying", withCode, location: next.position, signed: true });
      return next.position;
    }
    return whenUnlocated(withCode, next);
  }

  async function verify(qr: string | null) {
    const remote = punch.mode === "remote";
    setPhase({ kind: "verifying", withCode: qr !== null, location: remote ? null : "searching", signed: false });
    try {
      // A remote person is asked for no position: the server would drop it. The search runs while the face is asked:
      // waiting for it first left the person seconds before Face ID.
      // Without one in time the person is asked before the mark goes (Victor, 2026-12-09).
      const searching: Promise<Locating> = remote ? Promise.resolve({ kind: "denied" }) : locate();
      const locating = searching.then((found) => (found.kind === "found" ? found.position : null));
      void locating.then((found) => {
        if (remote) return;
        // Each step ticks with a light tap, as the canvas says.
        stepFeel();
        setPhase((now) => (now?.kind === "verifying" ? { ...now, location: found ?? "none" } : now));
      });
      const signed = () => {
        stepFeel();
        setPhase((now) => (now?.kind === "verifying" ? { ...now, signed: true } : now));
      };
      // What the person chose when none came; otherwise the one found.
      let chosen: Position | null | undefined;
      const result = await takeMark({
        slug: session.slug,
        token: session.token,
        type,
        qr,
        position: locating,
        onSigned: signed,
        ...(remote ? {} : { onUnlocated: async () => (chosen = await whenUnlocated(qr !== null, await searching)) }),
      });
      const position = chosen === undefined ? await locating : chosen;
      if (result.ok) {
        // The mark was signed by the key, unlocked by the face or the fingerprint: that is the person's confirmation, and Hoy
        // shows the hours (and when the person leaves) without asking again.
        useSession.getState().markVerified();
        // Inicio reloads at once: it puts the next step on the widget and the Live Activity even if the person never taps Listo.
        void queryClient.invalidateQueries({ queryKey: ["home"] });
        // A flagged mark stayed, but the hand feels a warning: Recursos Humanos will see it.
        if (flagReason(result.flag) === null) successFeel();
        else warningFeel();
        // The day on the locked screen is the person's choice: asked once, right after an entry.
        if (type === "start") {
          void askLiveDay(() => {
            void queryClient.invalidateQueries({ queryKey: ["home"] });
          });
        }
        rememberFlag(result, position, punch.zones);
        setPhase({ kind: "done", result, position });
        return;
      }
      if (result.reason === "agreement_not_accepted") {
        router.replace("/agreement");
        return;
      }
      failureFeel();
      setPhase({ kind: "refused", message: `${whereRead(result.reason, position, punch.zones)}${refusalMessage(result.reason, result.center)}`, retry: RETRIABLE.has(result.reason) });
    } catch (error) {
      if (error instanceof ApiError && error.code === "cancelled") {
        warningFeel();
        flash({ title: "Canceló la verificación.", body: "No se registró ninguna marca." });
        router.back();
        return;
      }
      if (error instanceof ApiError && error.code === "network_error") {
        // Without a connection the mark is kept in the phone, signed, and goes on its own later (jornada §4).
        router.replace({ pathname: "/mark-offline", params: { type, ...(qr === null ? {} : { qr }) } });
        return;
      }
      failureFeel();
      setPhase({ kind: "refused", message: errorMessage(error), retry: true });
    }
  }

  function proceed() {
    if (needsCode) setPhase({ kind: "scan", problem: null });
    else void verify(null);
  }

  function begin() {
    if (punch.agreement !== null) router.replace("/agreement");
    else if (confirmation !== null) setPhase({ kind: "confirm", confirmation });
    else proceed();
  }

  function scanned(value: string) {
    const reading = qrCodeFrom(value, session.slug);
    if (reading.ok) void verify(reading.code);
    else setPhase({ kind: "scan", problem: QR_PROBLEMS[reading.reason] });
  }

  // Inicio reloads behind; the person leaves at once. Opened from the widget or a link there is nothing to go back to.
  function finish(next: "/week" | null) {
    void queryClient.invalidateQueries({ queryKey: ["home"] });
    void queryClient.invalidateQueries({ queryKey: ["punch"] });
    if (next !== null) router.replace(next);
    else if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return { phase, begin, proceed, scanned, retryScan: () => {
    setPhase({ kind: "scan", problem: null });
  }, locateAgain: () => {
    answer.current("again");
  }, markUnlocated: () => {
    answer.current("without");
  }, leaveUnlocated: () => {
    answer.current("back");
  }, finish };
}
