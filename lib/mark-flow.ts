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
  /** Whether the mark asks for a position: all but remote work. Without one it is not sent (Victor, 2026-12-10). */
  needsPosition?: boolean;
}

/** The answer of a mark that never left the phone: it asked for a position and none came. */
const NO_LOCATION: MarkResult = { ok: false, reason: "no_location", next: [], agreement: null, center: null };

/**
 * One mark: the person confirms, the phone signs a fresh challenge (`mark:`) and the server takes it or says why not. No mark is
 * taken without a position, in a store or in the field (Victor, 2026-12-10): one that asks for it and has none after the face
 * is not sent, and the person reads why and tries again.
 */
export async function takeMark({ slug, token, type, qr, position, onSigned, needsPosition = false }: MarkAttempt): Promise<MarkResult> {
  const sign = () =>
    signFresh("Confirme que es usted para marcar", () => markChallenge(slug, token), "mark:").then((signed) => {
      onSigned?.();
      return signed;
    });
  const [signed, at] = await Promise.all([sign(), position]);
  if (needsPosition && at === null) return NO_LOCATION;
  return sendMark(slug, token, { type, ...signed, qr, position: at });
}

/** Whether Humetría may read the position, asking the first time: without it no mark goes, so the face is not asked for nothing. */
export async function locationAllowed(): Promise<boolean> {
  try {
    return (await requestForegroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Signs the version of the agreement the person read, with their stroke or without («No puedo trazar»): the phone signs the acta's hash (`sign:`). */
export async function signAgreement(slug: string, token: string, version: number, stroke: Stroke | null): Promise<AgreementStep> {
  const step = await beginAgreement(slug, token, version, stroke);
  if (step.kind !== "sign") return step;
  const signature = await signWithPhone("Confirme que es usted para firmar el acuerdo", step.challenge, "sign:");
  return acceptAgreement(slug, token, step.pending, signature);
}

/** A reading this close says on which side of a zone's edge the person is. */
const GOOD_ENOUGH = 50;
/** iPhone's most precise fix can take ten seconds: past this, the best reading so far goes. */
const PATIENCE = 3_000;
/** Where the phone already was this recently still says where the person marks. */
const LAST_KNOWN_AGE = 120_000;
/** A cold GPS (the first mark of the day, indoors) can take this long for its first reading. */
const LONGEST = 15_000;

export type Locating = { kind: "found"; position: Position } | { kind: "denied" } | { kind: "lost" };

/**
 * The position now, only when marking (criterio 3.4): never in the background nor kept by the app. It listens only while
 * marking, takes the first reading good enough for the zone or, after three seconds, the best one it has. With none by
 * then it takes where the phone was in the last two minutes, or else the first reading that comes within fifteen seconds.
 * «denied» without permission; «lost» without any reading in time or when the phone fails.
 */
export async function locate(): Promise<Locating> {
  const permission = await requestForegroundPermissionsAsync();
  if (!permission.granted) return { kind: "denied" };
  try {
    const position = await listen();
    return position === null ? { kind: "lost" } : { kind: "found", position };
  } catch {
    return { kind: "lost" };
  }
}

/** The position now, or null without permission or reading: see {@link locate}. */
export async function currentPosition(): Promise<Position | null> {
  const found = await locate();
  return found.kind === "found" ? found.position : null;
}

async function lastKnown(): Promise<Position | null> {
  try {
    const found = await getLastKnownPositionAsync({ maxAge: LAST_KNOWN_AGE });
    if (found === null || found.coords.accuracy === null) return null;
    return { latitude: found.coords.latitude, longitude: found.coords.longitude, accuracy: found.coords.accuracy };
  } catch {
    return null;
  }
}

async function listen(): Promise<Position | null> {
  let best: Position | null = null;
  let patient = true;
  let stop: () => void = () => undefined;
  const settled = new Promise<void>((resolve) => {
    stop = resolve;
  });
  const longest = setTimeout(stop, LONGEST);
  const patience = setTimeout(() => {
    patient = false;
    if (best !== null) {
      stop();
      return;
    }
    void lastKnown().then((recent) => {
      if (recent === null || best !== null) return;
      best = recent;
      stop();
    });
  }, PATIENCE);
  try {
    const subscription = await watchPositionAsync({ accuracy: Accuracy.High, timeInterval: 250, distanceInterval: 0 }, ({ coords }) => {
      if (coords.accuracy === null) return;
      if (best === null || coords.accuracy < best.accuracy) best = { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy };
      if (coords.accuracy <= GOOD_ENOUGH || !patient) stop();
    });
    await settled;
    subscription.remove();
    return best;
  } finally {
    clearTimeout(longest);
    clearTimeout(patience);
  }
}
