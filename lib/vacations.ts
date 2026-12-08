import type { WorkerSession } from "../types/worker";
import { ApiError, apiFetch } from "./api";
import { isRecord } from "./guards";
import { withProof } from "./proof";

/** A period of the balance (LFT art. 76): what was granted, what is left and until when it can be enjoyed. */
export interface VacationPeriod {
  year: number;
  granted: number;
  available: number;
  enjoyBy: string;
  mayPrescribe: boolean;
}

export interface LeaveRequest {
  id: string;
  /** `null` for vacations; the leave type's name otherwise. */
  type: string | null;
  startsOn: string;
  endsOn: string;
  workingDays: number;
  status: string;
  statusLabel: string;
  hadBalance: boolean;
  rejectionReason: string | null;
  canCancel: boolean;
}

export interface Vacations {
  today: string;
  periods: VacationPeriod[];
  advanced: number;
  waiting: number;
  requests: { data: LeaveRequest[]; page: number; lastPage: number; total: number };
  types: { id: string; name: string }[];
  holidays: string[];
}

export interface LeavePreview {
  workingDays: number;
  hadBalance: boolean;
  shortBy: number;
  continuousNotice: boolean;
}

export interface LeaveDates {
  startsOn: string;
  endsOn: string;
  leaveTypeId: string | null;
}

function path(slug: string, rest: string): string {
  return `/companies/${encodeURIComponent(slug)}/${rest}`;
}

function isRequest(value: unknown): value is LeaveRequest {
  return isRecord(value) && typeof value["id"] === "string" && typeof value["startsOn"] === "string" && typeof value["endsOn"] === "string"
    && typeof value["workingDays"] === "number" && typeof value["status"] === "string" && typeof value["canCancel"] === "boolean";
}

function isVacations(value: unknown): value is Vacations {
  return isRecord(value) && typeof value["today"] === "string" && Array.isArray(value["periods"]) && typeof value["waiting"] === "number"
    && isRecord(value["requests"]) && Array.isArray(value["requests"]["data"]) && Array.isArray(value["types"]) && Array.isArray(value["holidays"]);
}

function isPreview(value: unknown): value is LeavePreview {
  return isRecord(value) && typeof value["workingDays"] === "number" && typeof value["hadBalance"] === "boolean" && typeof value["shortBy"] === "number";
}

function requestFrom(value: unknown): LeaveRequest {
  const request = isRecord(value) ? value["request"] : null;
  if (!isRequest(request)) throw new ApiError("invalid_response", 200);
  return request;
}

/** Why the portal refuses the dates (`leave_refused`), or null for any other failure. */
function refusedFor(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.code !== "leave_refused" || !isRecord(error.body)) return null;
  const { reason } = error.body;
  return typeof reason === "string" ? reason : null;
}

export async function fetchVacations(slug: string, token: string, page: number): Promise<Vacations> {
  const read = await apiFetch(path(slug, `vacations?page=${String(page)}`), { sessionToken: token });
  if (!isVacations(read)) throw new ApiError("invalid_response", 200);
  return read;
}

export type PreviewResult = { kind: "preview"; preview: LeavePreview } | { kind: "refused"; reason: string };

/** The working days the dates would take and whether the balance covers them; writes nothing. */
export async function previewLeave(slug: string, token: string, dates: LeaveDates): Promise<PreviewResult> {
  try {
    const read = await apiFetch(path(slug, "vacations/preview"), { method: "POST", sessionToken: token, body: { ...dates } });
    if (!isPreview(read)) throw new ApiError("invalid_response", 200);
    return { kind: "preview", preview: read };
  } catch (error) {
    const reason = refusedFor(error);
    if (reason === null) throw error;
    return { kind: "refused", reason };
  }
}

export type LeaveResult = { kind: "sent"; request: LeaveRequest } | { kind: "refused"; reason: string };

/** Asks for the days, with recent proof (the face or the finger when the server asks for it). */
export async function requestLeave(
  session: WorkerSession,
  ask: LeaveDates & { note: string },
  onRenewed: (session: WorkerSession) => Promise<void>,
): Promise<LeaveResult> {
  try {
    const sent = await withProof(session, (token) => apiFetch(path(session.slug, "vacations/requests"), { method: "POST", sessionToken: token, body: { ...ask } }), onRenewed);
    return { kind: "sent", request: requestFrom(sent) };
  } catch (error) {
    const reason = refusedFor(error);
    if (reason === null) throw error;
    return { kind: "refused", reason };
  }
}

export type CancelResult = { kind: "cancelled"; request: LeaveRequest } | { kind: "already_decided" };

export async function cancelLeave(session: WorkerSession, id: string, onRenewed: (session: WorkerSession) => Promise<void>): Promise<CancelResult> {
  try {
    const done = await withProof(session, (token) => apiFetch(path(session.slug, `vacations/requests/${encodeURIComponent(id)}/cancel`), { method: "POST", sessionToken: token }), onRenewed);
    return { kind: "cancelled", request: requestFrom(done) };
  } catch (error) {
    if (error instanceof ApiError && error.code === "already_decided") return { kind: "already_decided" };
    throw error;
  }
}
