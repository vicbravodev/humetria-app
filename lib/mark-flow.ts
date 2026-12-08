import { authenticateAsync } from "expo-local-authentication";
import { Accuracy, getCurrentPositionAsync, requestForegroundPermissionsAsync } from "expo-location";

import type { NextMark } from "../types/worker";
import { ApiError } from "./api";
import { readDevice } from "./auth";
import { signChallenge } from "./crypto";
import type { AgreementStep, MarkResult, Position } from "./punch";
import { acceptAgreement, beginAgreement, markChallenge, sendMark } from "./punch";
import type { Stroke } from "./stroke";

export interface MarkAttempt {
  slug: string;
  token: string;
  type: NextMark;
  qr: string | null;
  position: Position | null;
}

// Each signature needs the finger or the face first (criterio 5.1): the session alone never marks nor signs.
async function confirm(promptMessage: string): Promise<string> {
  const result = await authenticateAsync({ promptMessage });
  if (!result.success) throw new ApiError("cancelled", 0);
  const device = await readDevice();
  if (device === null) throw new ApiError("key_unusable", 401);
  return device.privateKey;
}

/** One mark: the person confirms, the phone signs a fresh challenge (`mark:`) and the server takes it or says why not. */
export async function takeMark({ slug, token, type, qr, position }: MarkAttempt): Promise<MarkResult> {
  const privateKey = await confirm("Confirme que es usted para marcar");
  const challenge = await markChallenge(slug, token);
  const signature = await signChallenge(privateKey, challenge, "mark:");
  return sendMark(slug, token, { type, challenge, signature, qr, position });
}

/** Signs the version of the agreement the person read, with their stroke or without («No puedo trazar»): the phone signs the acta's hash (`sign:`). */
export async function signAgreement(slug: string, token: string, version: number, stroke: Stroke | null): Promise<AgreementStep> {
  const step = await beginAgreement(slug, token, version, stroke);
  if (step.kind !== "sign") return step;
  const privateKey = await confirm("Confirme que es usted para firmar el acuerdo");
  const signature = await signChallenge(privateKey, step.challenge, "sign:");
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
