import type { Stroke } from "./stroke";
import type { NextMark } from "../types/worker";
import { ApiError, apiFetch } from "./api";
import { isRecord } from "./guards";

// Marcar from the app: contract docs/api/marcar.md of the backend.

export interface PunchMark {
  type: NextMark;
  time: string;
  date: string;
  /** The zone of a mark taken away from the person's center; null at their own. */
  clock: string | null;
}

export interface Agreement {
  version: number;
  body: string;
}

export interface PunchScreen {
  now: string;
  center: string | null;
  timezone: string;
  mode: "onsite" | "remote";
  marks: PunchMark[];
  next: NextMark[];
  qrTypes: NextMark[];
  /** The circles of the person's center (radius in meters), for the reminder on arrival; empty for remote work. */
  zones: Zone[];
  agreement: Agreement | null;
}

export interface Zone {
  latitude: number;
  longitude: number;
  radius: number;
}

function isZone(value: unknown): value is Zone {
  return isRecord(value) && typeof value["latitude"] === "number" && typeof value["longitude"] === "number" && typeof value["radius"] === "number";
}

export interface Position {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export interface MarkRequest {
  type: NextMark;
  challenge: string;
  signature: string;
  qr: string | null;
  position: Position | null;
}

export type MarkResult =
  | {
      ok: true;
      marks: PunchMark[];
      next: NextMark[];
      flag: string | null;
      evidence: Evidence;
    }
  | {
      ok: false;
      reason: string;
      next: NextMark[];
      agreement: Agreement | null;
      center: string | null;
    };

/** The acta just signed and the folio printed on it (firmas.md §1). */
export interface SignedActa {
  id: string;
  folio: string;
}

function signedActa(value: unknown): SignedActa | null {
  return isRecord(value) && typeof value["id"] === "string" && typeof value["folio"] === "string" ? { id: value["id"], folio: value["folio"] } : null;
}

export type AgreementStep =
  | { kind: "sign"; pending: string; challenge: string }
  | { kind: "accepted"; acta: SignedActa | null }
  | { kind: "outdated"; agreement: Agreement };

export type QrReading =
  | { ok: true; code: string }
  | { ok: false; reason: "other_company" | "not_a_code" };

const MARK_TYPES: readonly NextMark[] = [
  "start",
  "break_start",
  "break_end",
  "end",
];
export type Evidence = "strong" | "medium" | "basic";

const EVIDENCE: readonly Evidence[] = ["strong", "medium", "basic"];

function isNextMark(value: unknown): value is NextMark {
  return MARK_TYPES.some((type) => type === value);
}

function marksList(value: unknown): value is NextMark[] {
  return Array.isArray(value) && value.every(isNextMark);
}

function isPunchMark(value: unknown): value is PunchMark {
  return (
    isRecord(value) &&
    isNextMark(value["type"]) &&
    typeof value["time"] === "string" &&
    typeof value["date"] === "string" &&
    (value["clock"] === null || typeof value["clock"] === "string")
  );
}

function isPunchMarks(value: unknown): value is PunchMark[] {
  return Array.isArray(value) && value.every(isPunchMark);
}

function isAgreement(value: unknown): value is Agreement {
  return (
    isRecord(value) &&
    typeof value["version"] === "number" &&
    typeof value["body"] === "string"
  );
}

function isPunchScreen(value: unknown): value is PunchScreen {
  return (
    isRecord(value) &&
    typeof value["now"] === "string" &&
    (value["center"] === null || typeof value["center"] === "string") &&
    typeof value["timezone"] === "string" &&
    (value["mode"] === "onsite" || value["mode"] === "remote") &&
    isPunchMarks(value["marks"]) &&
    marksList(value["next"]) &&
    marksList(value["qrTypes"]) &&
    Array.isArray(value["zones"]) &&
    value["zones"].every(isZone) &&
    (value["agreement"] === null || isAgreement(value["agreement"]))
  );
}

function evidenceOf(value: unknown): Evidence | null {
  return EVIDENCE.find((level) => level === value) ?? null;
}

function companyPath(slug: string, path: string): string {
  return `/companies/${encodeURIComponent(slug)}/${path}`;
}

export async function fetchPunch(
  slug: string,
  sessionToken: string,
): Promise<PunchScreen> {
  const response = await apiFetch(companyPath(slug, "punch"), { sessionToken });
  if (!isPunchScreen(response)) throw new ApiError("invalid_response", 200);
  return response;
}

/** A challenge of 60 seconds, for one mark of the phone of this session. */
export async function markChallenge(
  slug: string,
  sessionToken: string,
): Promise<string> {
  const response = await apiFetch(companyPath(slug, "punch/challenge"), {
    method: "POST",
    sessionToken,
  });
  if (!isRecord(response) || typeof response["challenge"] !== "string")
    throw new ApiError("invalid_response", 200);
  return response["challenge"];
}

function refusal(error: unknown): MarkResult | null {
  if (
    !(error instanceof ApiError) ||
    error.code !== "mark_rejected" ||
    !isRecord(error.body)
  )
    return null;
  const { reason, next, agreement, center } = error.body;
  if (typeof reason !== "string" || !marksList(next)) return null;
  return {
    ok: false,
    reason,
    next,
    agreement: isAgreement(agreement) ? agreement : null,
    center: typeof center === "string" ? center : null,
  };
}

/** A mark taken, or refused by the rules (`reason`); any other error is thrown as it came. */
export async function sendMark(
  slug: string,
  sessionToken: string,
  mark: MarkRequest,
): Promise<MarkResult> {
  let response: unknown;
  try {
    response = await apiFetch(companyPath(slug, "punch"), {
      method: "POST",
      sessionToken,
      body: { ...mark },
    });
  } catch (error: unknown) {
    const refused = refusal(error);
    if (refused === null) throw error;
    return refused;
  }

  const evidence = isRecord(response) ? evidenceOf(response["evidence"]) : null;
  if (
    !isRecord(response) ||
    !isPunchMarks(response["marks"]) ||
    !marksList(response["next"]) ||
    evidence === null
  ) {
    throw new ApiError("invalid_response", 201);
  }
  const flag = response["flag"];
  return {
    ok: true,
    marks: response["marks"],
    next: response["next"],
    flag: typeof flag === "string" ? flag : null,
    evidence,
  };
}

function outdated(error: unknown): AgreementStep | null {
  if (
    !(error instanceof ApiError) ||
    error.code !== "agreement_outdated" ||
    !isRecord(error.body)
  )
    return null;
  const { agreement } = error.body;
  return isAgreement(agreement) ? { kind: "outdated", agreement } : null;
}

async function agreementStep(
  slug: string,
  path: string,
  sessionToken: string,
  body: Record<string, unknown>,
): Promise<AgreementStep> {
  let response: unknown;
  try {
    response = await apiFetch(companyPath(slug, path), {
      method: "POST",
      sessionToken,
      body,
    });
  } catch (error: unknown) {
    const step = outdated(error);
    if (step === null) throw error;
    return step;
  }

  if (isRecord(response) && response["accepted"] === true)
    return { kind: "accepted", acta: signedActa(response["acta"]) };
  if (
    isRecord(response) &&
    typeof response["pending"] === "string" &&
    typeof response["challenge"] === "string"
  ) {
    return {
      kind: "sign",
      pending: response["pending"],
      challenge: response["challenge"],
    };
  }
  throw new ApiError("invalid_response", 200);
}

/** Begins signing the version the person read: the hash to sign, or that it was already accepted or changed. */
export function beginAgreement(
  slug: string,
  sessionToken: string,
  version: number,
  stroke: Stroke | null,
): Promise<AgreementStep> {
  return agreementStep(slug, "agreement/challenge", sessionToken, { version, stroke });
}

/** Sends the phone's signature (`sign:` and the hash) of the agreement begun. */
export function acceptAgreement(
  slug: string,
  sessionToken: string,
  pending: string,
  signature: string,
): Promise<AgreementStep> {
  return agreementStep(slug, "agreement", sessionToken, { pending, signature });
}

/**
 * The code of a center's screen, read by the camera: the screen shows `…/me/{slug}/punch?q=…` and the app sends only `q`. A
 * code of another company is not sent: it says so.
 */
export function qrCodeFrom(scanned: string, slug: string): QrReading {
  const match = /\/me\/([^/?#]+)\/punch\?(?:[^#]*&)?q=([^&#]+)/.exec(scanned);
  const scannedSlug = match?.[1];
  const code = match?.[2];
  if (scannedSlug === undefined || code === undefined)
    return { ok: false, reason: "not_a_code" };
  if (decodeURIComponent(scannedSlug) !== slug)
    return { ok: false, reason: "other_company" };
  return { ok: true, code: decodeURIComponent(code) };
}
