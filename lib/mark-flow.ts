import { Accuracy, getCurrentPositionAsync, requestForegroundPermissionsAsync } from "expo-location";

import type { NextMark } from "../types/worker";
import type { AgreementStep, MarkResult, Position } from "./punch";
import { acceptAgreement, beginAgreement, markChallenge, sendMark } from "./punch";
import type { Stroke } from "./stroke";
import { signFresh, signWithPhone } from "./unlock";

export interface MarkAttempt {
  slug: string;
  token: string;
  type: NextMark;
  qr: string | null;
  /** Where the phone is, or the search for it: the face is asked meanwhile, and the mark goes once both are done. */
  position: Position | null | Promise<Position | null>;
}

/** One mark: the person confirms, the phone signs a fresh challenge (`mark:`) and the server takes it or says why not. */
export async function takeMark({ slug, token, type, qr, position }: MarkAttempt): Promise<MarkResult> {
  const [{ challenge, signature }, at] = await Promise.all([
    signFresh("Confirme que es usted para marcar", () => markChallenge(slug, token), "mark:"),
    position,
  ]);
  return sendMark(slug, token, { type, challenge, signature, qr, position: at });
}

/** Signs the version of the agreement the person read, with their stroke or without («No puedo trazar»): the phone signs the acta's hash (`sign:`). */
export async function signAgreement(slug: string, token: string, version: number, stroke: Stroke | null): Promise<AgreementStep> {
  const step = await beginAgreement(slug, token, version, stroke);
  if (step.kind !== "sign") return step;
  const signature = await signWithPhone("Confirme que es usted para firmar el acuerdo", step.challenge, "sign:");
  return acceptAgreement(slug, token, step.pending, signature);
}

/**
 * The position now, only when marking (criterio 3.4): never in the background nor kept by the app. Null without permission or
 * when the phone cannot tell how accurate it is; the server then says whether the mark needs it.
 */
export async function currentPosition(): Promise<Position | null> {
  const permission = await requestForegroundPermissionsAsync();
  if (!permission.granted) return null;
  try {
    const { coords } = await getCurrentPositionAsync({ accuracy: Accuracy.High });
    return coords.accuracy === null ? null : { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy };
  } catch {
    return null;
  }
}
