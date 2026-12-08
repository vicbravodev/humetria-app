import type { WorkerSession } from "../types/worker";
import { API_BASE, APP_VERSION, ApiError, apiFetch } from "./api";
import { isRecord } from "./guards";
import { withProof } from "./proof";
import type { Stroke } from "./stroke";
import { signWithPhone } from "./unlock";

/* «Mi ingreso» (docs/api/jornada.md §5 in the backend): the file of a new person, their data and the receipt of the contract. */

export interface OnboardingDocument {
  id: string;
  name: string;
  required: boolean;
  status: "pending" | "uploaded" | "accepted" | "rejected";
  rejection: { reason: string; note: string | null } | null;
}

export interface Beneficiary {
  name: string;
  relationship: string;
  percent: number;
}

export interface Onboarding {
  startsOn: string;
  started: boolean;
  center: string | null;
  progress: { ready: number; total: number };
  documents: OnboardingDocument[];
  identity: { curp: string | null; rfc: string | null; nss: string | null };
  contract: { maritalStatus: string | null; nationality: string | null; address: string | null; genderConfirmed: boolean | null; beneficiaries: Beneficiary[] };
  maritalStatuses: { value: string; label: string }[];
  contractSheet: { printable: boolean; kind: string; acknowledged: boolean; sign: { kind: string; reference: string } | null } | null;
}

export interface OnboardingData {
  curp: string;
  rfc: string;
  nss: string;
  gender_confirmed: "yes" | "no" | null;
  marital_status: string | null;
  nationality: string;
  address: string;
  beneficiaries: Beneficiary[];
}

type Renewed = (session: WorkerSession) => Promise<void>;

function path(slug: string, rest: string): string {
  return `/companies/${encodeURIComponent(slug)}/${rest}`;
}

function isOnboarding(value: unknown): value is Onboarding {
  return isRecord(value) && typeof value["startsOn"] === "string" && isRecord(value["progress"]) && Array.isArray(value["documents"])
    && isRecord(value["identity"]) && isRecord(value["contract"]) && Array.isArray(value["maritalStatuses"]);
}

export async function fetchOnboarding(session: WorkerSession, onRenewed: Renewed): Promise<Onboarding> {
  const read = await withProof(session, (token) => apiFetch(path(session.slug, "onboarding"), { sessionToken: token }), onRenewed);
  if (!isOnboarding(read)) throw new ApiError("invalid_response", 200);
  return read;
}

/** A photo (or a PDF) the phone already has on disk, as React Native sends a file in a form. */
export interface PickedFile {
  uri: string;
  name: string;
}

async function upload(slug: string, token: string, id: string, file: PickedFile): Promise<unknown> {
  let response: Response;
  try {
    // The photo the camera left on disk, read as a Blob: the standard form, with no React Native-only shape.
    const blob = await (await fetch(file.uri)).blob();
    const form = new FormData();
    form.append("file", blob, file.name);
    response = await fetch(`${API_BASE}${path(slug, `onboarding/documents/${encodeURIComponent(id)}`)}`, {
      method: "POST",
      headers: { Accept: "application/json", "X-App-Version": APP_VERSION, Authorization: `Bearer ${token}` },
      credentials: "omit",
      body: form,
    });
  } catch {
    throw new ApiError("network_error", 0);
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(isRecord(payload) && typeof payload["code"] === "string" ? payload["code"] : "unknown", response.status, payload);
  return payload;
}

export type SaveResult = { kind: "saved" } | { kind: "refused"; fields: Record<string, string> };

function fieldsOf(error: unknown): Record<string, string> | null {
  if (!(error instanceof ApiError) || error.code !== "onboarding_refused" || !isRecord(error.body) || !isRecord(error.body["fields"])) return null;
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(error.body["fields"])) if (typeof value === "string") fields[key] = value;
  return fields;
}

/** Hands a document to RH; what the module refuses comes back by field, in the portal's words. */
export async function uploadDocument(session: WorkerSession, id: string, file: PickedFile, onRenewed: Renewed): Promise<SaveResult> {
  try {
    await withProof(session, (token) => upload(session.slug, token, id, file), onRenewed);
    return { kind: "saved" };
  } catch (error) {
    const fields = fieldsOf(error);
    if (fields === null) throw error;
    return { kind: "refused", fields };
  }
}

export async function saveData(session: WorkerSession, data: OnboardingData, onRenewed: Renewed): Promise<SaveResult> {
  try {
    await withProof(session, (token) => apiFetch(path(session.slug, "onboarding/data"), { method: "PUT", sessionToken: token, body: { ...data } }), onRenewed);
    return { kind: "saved" };
  } catch (error) {
    const fields = fieldsOf(error);
    if (fields === null) throw error;
    return { kind: "refused", fields };
  }
}

export type SignDocument = { kind: "read"; title: string; text: string } | { kind: "signed"; acta: string; folio: string; signedAt: string };

/** The document to sign (§5.3), or its acta when it was signed already. */
export async function readSign(session: WorkerSession, sign: { kind: string; reference: string }, onRenewed: Renewed): Promise<SignDocument> {
  const query = `sign?kind=${encodeURIComponent(sign.kind)}&reference=${encodeURIComponent(sign.reference)}`;
  const read = await withProof(session, (token) => apiFetch(path(session.slug, query), { sessionToken: token }), onRenewed);
  const signed = isRecord(read) ? read["signed"] : null;
  if (isRecord(signed) && typeof signed["acta"] === "string" && typeof signed["folio"] === "string" && typeof signed["signedAt"] === "string") {
    return { kind: "signed", acta: signed["acta"], folio: signed["folio"], signedAt: signed["signedAt"] };
  }
  const document = isRecord(read) ? read["document"] : null;
  if (!isRecord(document) || typeof document["title"] !== "string" || typeof document["text"] !== "string") throw new ApiError("invalid_response", 200);
  return { kind: "read", title: document["title"], text: document["text"] };
}

export type SignResult = { kind: "signed"; acta: string; folio: string } | { kind: "changed" };

/** Signs that the person received the document: the face or the finger, then `sign:` + the challenge. */
export async function signDocument(session: WorkerSession, sign: { kind: string; reference: string }, stroke: Stroke | null): Promise<SignResult> {
  const begun = await apiFetch(path(session.slug, "sign/challenge"), { method: "POST", sessionToken: session.token, body: { ...sign, stroke } });
  if (!isRecord(begun) || typeof begun["pending"] !== "string" || typeof begun["challenge"] !== "string") throw new ApiError("invalid_response", 200);
  const signature = await signWithPhone("Confirme que es usted para firmar que recibió su contrato", begun["challenge"], "sign:");
  try {
    const done = await apiFetch(path(session.slug, "sign"), { method: "POST", sessionToken: session.token, body: { pending: begun["pending"], signature } });
    if (!isRecord(done) || typeof done["acta"] !== "string" || typeof done["folio"] !== "string") throw new ApiError("invalid_response", 201);
    return { kind: "signed", acta: done["acta"], folio: done["folio"] };
  } catch (error) {
    if (error instanceof ApiError && error.code === "document_changed") return { kind: "changed" };
    throw error;
  }
}
