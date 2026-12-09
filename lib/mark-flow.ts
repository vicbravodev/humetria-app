import { Accuracy, getLastKnownPositionAsync, requestForegroundPermissionsAsync, watchPositionAsync } from "expo-location";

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
  /** The key signed (the face or the finger passed): the sheet ticks «Que es usted» and starts sending. */
  onSigned?: () => void;
}

/** One mark: the person confirms, the phone signs a fresh challenge (`mark:`) and the server takes it or says why not. */
export async function takeMark({ slug, token, type, qr, position, onSigned }: MarkAttempt): Promise<MarkResult> {
  const signing = signFresh("Confirme que es usted para marcar", () => markChallenge(slug, token), "mark:").then((signed) => {
    onSigned?.();
    return signed;
  });
  const [{ challenge, signature }, at] = await Promise.all([signing, position]);
  return sendMark(slug, token, { type, challenge, signature, qr, position: at });
}

/** Signs the version of the agreement the person read, with their stroke or without («No puedo trazar»): the phone signs the acta's hash (`sign:`). */
export async function signAgreement(slug: string, token: string, version: number, stroke: Stroke | null): Promise<AgreementStep> {
  const step = await beginAgreement(slug, token, version, stroke);
  if (step.kind !== "sign") return step;
  const signature = await signWithPhone("Confirme que es usted para firmar el acuerdo", step.challenge, "sign:");
  return acceptAgreement(slug, token, step.pending, signature);
}

/** How old the phone's last reading may be to go when no fresh one came: the server decides with it, as with any. */
const LAST_KNOWN_AGE = 120_000;

async function lastKnown(): Promise<Position | null> {
  const last = await getLastKnownPositionAsync({ maxAge: LAST_KNOWN_AGE });
  if (last === null || last.coords.accuracy === null) return null;
  return { latitude: last.coords.latitude, longitude: last.coords.longitude, accuracy: last.coords.accuracy };
}

/** A reading this close says on which side of a zone's edge the person is. */
const GOOD_ENOUGH = 50;
/** iPhone's most precise fix can take ten seconds: past this, the best reading so far goes. */
const PATIENCE = 3_000;

/**
 * The position now, only when marking (criterio 3.4): never in the background nor kept by the app. It listens only while
 * marking, takes the first reading good enough for the zone or, after three seconds, the best one it has. Null without
 * permission, without any reading with its accuracy in time, or when the phone fails.
 */
export async function currentPosition(): Promise<Position | null> {
  const permission = await requestForegroundPermissionsAsync();
  if (!permission.granted) return null;
  // Held in an object: the readings arrive in a callback, where a plain `let` would read as never set.
  const found: { best: Position | null } = { best: null };
  let stop: () => void = () => undefined;
  const settled = new Promise<void>((resolve) => {
    stop = resolve;
  });
  const timer = setTimeout(stop, PATIENCE);
  try {
    const subscription = await watchPositionAsync({ accuracy: Accuracy.High, timeInterval: 250, distanceInterval: 0 }, ({ coords }) => {
      if (coords.accuracy === null) return;
      if (found.best === null || coords.accuracy < found.best.accuracy) found.best = { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy };
      if (coords.accuracy <= GOOD_ENOUGH) stop();
    });
    await settled;
    subscription.remove();
    return found.best ?? (await lastKnown());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
