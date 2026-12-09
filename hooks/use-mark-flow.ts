import { useQueryClient } from "@tanstack/react-query";
import { NotificationFeedbackType, notificationAsync } from "expo-haptics";
import { router } from "expo-router";
import { useRef, useState } from "react";

import { ApiError } from "../lib/api";
import { errorMessage } from "../lib/error-messages";
import { askLiveDay } from "../lib/live-day";
import { useFlash } from "../lib/flash";
import type { Confirmation } from "../lib/mark-confirm";
import { type Locating, locate, takeMark } from "../lib/mark-flow";
import { refusalMessage } from "../lib/mark-messages";
import { type MarkResult, type Position, type PunchScreen, qrCodeFrom } from "../lib/punch";
import type { NextMark, WorkerSession } from "../types/worker";

export type MarkPhase =
  | { kind: "confirm"; confirmation: Confirmation }
  | { kind: "scan"; problem: string | null }
  | { kind: "verifying"; withCode: boolean; located: boolean | null }
  | { kind: "unlocated" }
  | { kind: "done"; result: Extract<MarkResult, { ok: true }>; position: Position | null }
  | { kind: "refused"; message: string };

const QR_PROBLEMS = {
  other_company: "Este código es de otra empresa. Escanee el de la pantalla de su centro.",
  not_a_code: "Ese no es el código de la pantalla de un centro. Escanee el de su centro.",
};

/** One mark, step by step: the question when it is easy to get wrong, the center's code, the verification and the result. */
export function useMarkFlow(session: WorkerSession, type: NextMark, punch: PunchScreen, confirmation: Confirmation | null) {
  const queryClient = useQueryClient();
  const flash = useFlash((state) => state.show);
  const needsCode = punch.mode === "onsite" && punch.qrTypes.includes(type);
  const [phase, setPhase] = useState<MarkPhase | null>(null);
  const answer = useRef<(again: boolean) => void>(() => undefined);

  /** No position came: the person searches again, as many times as they want, or marks without one. */
  async function whenUnlocated(withCode: boolean, found: Locating): Promise<Position | null> {
    if (found.kind !== "lost") return null;
    void notificationAsync(NotificationFeedbackType.Warning);
    const again = await new Promise<boolean>((resolve) => {
      answer.current = resolve;
      setPhase({ kind: "unlocated" });
    });
    setPhase({ kind: "verifying", withCode, located: again ? null : false });
    if (!again) return null;
    const next = await locate();
    if (next.kind === "found") {
      setPhase({ kind: "verifying", withCode, located: true });
      return next.position;
    }
    return whenUnlocated(withCode, next);
  }

  async function verify(qr: string | null) {
    setPhase({ kind: "verifying", withCode: qr !== null, located: null });
    try {
      // A remote person is asked for no position: the server would drop it. The search runs while the face is asked:
      // waiting for it first left the person seconds before Face ID.
      // Without one in time the person is asked before the mark goes (Victor, 2026-12-09).
      const remote = punch.mode === "remote";
      const searching: Promise<Locating> = remote ? Promise.resolve({ kind: "denied" }) : locate();
      const locating = searching.then((found) => (found.kind === "found" ? found.position : null));
      void locating.then((found) => {
        setPhase((now) => (now?.kind === "verifying" ? { ...now, located: found !== null } : now));
      });
      // What the person chose when none came; otherwise the one found.
      let chosen: Position | null | undefined;
      const result = await takeMark({
        slug: session.slug,
        token: session.token,
        type,
        qr,
        position: locating,
        ...(remote ? {} : { onUnlocated: async () => (chosen = await whenUnlocated(qr !== null, await searching)) }),
      });
      const position = chosen === undefined ? await locating : chosen;
      if (result.ok) {
        // Inicio reloads at once: it puts the next step on the widget and the Live Activity even if the person never taps Listo.
        void queryClient.invalidateQueries({ queryKey: ["home"] });
        void notificationAsync(NotificationFeedbackType.Success);
        // The day on the locked screen is the person's choice: asked once, right after an entry.
        if (type === "start") {
          void askLiveDay(() => {
            void queryClient.invalidateQueries({ queryKey: ["home"] });
          });
        }
        setPhase({ kind: "done", result, position });
        return;
      }
      if (result.reason === "agreement_not_accepted") {
        router.replace("/agreement");
        return;
      }
      void notificationAsync(NotificationFeedbackType.Error);
      setPhase({ kind: "refused", message: refusalMessage(result.reason, result.center) });
    } catch (error) {
      if (error instanceof ApiError && error.code === "cancelled") {
        void notificationAsync(NotificationFeedbackType.Warning);
        flash({ title: "Canceló la verificación.", body: "No se registró ninguna marca." });
        router.back();
        return;
      }
      if (error instanceof ApiError && error.code === "network_error") {
        // Without a connection the mark is kept in the phone, signed, and goes on its own later (jornada §4).
        router.replace({ pathname: "/mark-offline", params: { type, ...(qr === null ? {} : { qr }) } });
        return;
      }
      void notificationAsync(NotificationFeedbackType.Error);
      setPhase({ kind: "refused", message: errorMessage(error) });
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
    answer.current(true);
  }, markUnlocated: () => {
    answer.current(false);
  }, finish };
}
