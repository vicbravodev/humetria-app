import type { NextMark } from "../types/worker";
import { ApiError, apiFetch } from "./api";
import { isRecord } from "./guards";
import { signWithPhone } from "./unlock";

/** A mark as Mi semana shows it (`PersonWeek`): never where it was taken nor with what. */
export interface WeekMark {
  id: string;
  type: NextMark;
  time: string;
  clock: string | null;
  nextDay: boolean;
  corrected: boolean;
  offline: boolean;
  review: string | null;
  reviewNote: string | null;
}

export interface WeekDay {
  date: string;
  marks: WeekMark[];
  workedMinutes: number;
  scheduledMinutes: number;
  restDay: boolean;
  missingEnd: boolean;
  absence: string | null;
  /** A holiday: those of the law always and, with Vacaciones y permisos, the company's. A server before it sends none. */
  holiday?: boolean;
  required: boolean;
  uncovered: boolean;
}

export interface WeekRequest {
  id: string;
  markId: string | null;
  type: NextMark;
  day: string;
  date: string;
  time: string;
  previous: string | null;
  status: string;
  superseded: boolean;
  note: string | null;
}

export interface Week {
  week: { start: string; end: string };
  status: "open" | "pending" | "confirmed" | "disputed";
  answeredAt: string | null;
  disputeReason: string | null;
  resolution: string | null;
  digest: string;
  blocked: string | null;
  days: WeekDay[];
  requests: WeekRequest[];
  summary: { ordinaryMinutes: number; overtimeMinutes: number };
  mayConfirm: boolean;
  mayDispute: boolean;
  previous: string;
  next: string | null;
}

const STATUSES: readonly Week["status"][] = ["open", "pending", "confirmed", "disputed"];

function isWeek(value: unknown): value is Week {
  return (
    isRecord(value) &&
    isRecord(value["week"]) &&
    typeof value["week"]["start"] === "string" &&
    typeof value["week"]["end"] === "string" &&
    STATUSES.some((status) => status === value["status"]) &&
    typeof value["digest"] === "string" &&
    Array.isArray(value["days"]) &&
    Array.isArray(value["requests"]) &&
    isRecord(value["summary"]) &&
    typeof value["mayConfirm"] === "boolean" &&
    typeof value["mayDispute"] === "boolean" &&
    typeof value["previous"] === "string"
  );
}

function companyPath(slug: string, path: string): string {
  return `/companies/${encodeURIComponent(slug)}/${path}`;
}

function weekFrom(value: unknown): Week {
  if (!isWeek(value)) throw new ApiError("invalid_response", 200);
  return value;
}

export async function fetchWeek(slug: string, token: string, start: string | null): Promise<Week> {
  const query = start === null ? "" : `?start=${encodeURIComponent(start)}`;
  return weekFrom(await apiFetch(companyPath(slug, `week${query}`), { sessionToken: token }));
}

export type WeekAnswer = { answer: "confirm" } | { answer: "dispute"; reason: string };

export type AnswerResult = { kind: "answered"; week: Week } | { kind: "refused"; reason: string; week: Week | null };

function refusal(error: unknown, code: string): { reason: string; body: Record<string, unknown> } | null {
  if (!(error instanceof ApiError) || error.code !== code || !isRecord(error.body)) return null;
  const { reason } = error.body;
  return typeof reason === "string" ? { reason, body: error.body } : null;
}

async function answerSteps(slug: string, token: string, week: Week, answer: WeekAnswer): Promise<Week> {
  const path = companyPath(slug, `week/${week.week.start}/answer`);
  const begun = await apiFetch(`${path}/challenge`, { method: "POST", sessionToken: token, body: { ...answer, digest: week.digest } });
  if (isRecord(begun) && isWeek(begun["week"])) return begun["week"];
  if (!isRecord(begun) || typeof begun["pending"] !== "string" || typeof begun["challenge"] !== "string") throw new ApiError("invalid_response", 200);

  const prompt = answer.answer === "confirm" ? "Confirme que es usted para confirmar su semana" : "Confirme que es usted para enviar su respuesta";
  const signature = await signWithPhone(prompt, begun["challenge"], "sign:");
  const done = await apiFetch(path, { method: "POST", sessionToken: token, body: { pending: begun["pending"], signature } });
  return weekFrom(isRecord(done) ? done["week"] : null);
}

/** Confirms the week read (its `digest`) or disputes it with a reason: the phone signs the acta (`sign:`). */
export async function answerWeek(slug: string, token: string, week: Week, answer: WeekAnswer): Promise<AnswerResult> {
  try {
    return { kind: "answered", week: await answerSteps(slug, token, week, answer) };
  } catch (error) {
    const refused = refusal(error, "week_rejected");
    if (refused === null) throw error;
    return { kind: "refused", reason: refused.reason, week: isWeek(refused.body["week"]) ? refused.body["week"] : null };
  }
}

export interface CorrectionChange {
  markId: string | null;
  type: NextMark;
  /** As the person's clock read it: `Y-m-d H:i`. */
  proposedAt: string;
}

export interface CorrectionAsk {
  changes: CorrectionChange[];
  reason: string;
  start: string;
}

export type CorrectionResult = { kind: "sent"; week: Week } | { kind: "refused"; reason: string };

/** Asks RH to correct or add marks: the phone signs a fresh challenge (`correction:`). */
export async function requestCorrection(slug: string, token: string, ask: CorrectionAsk): Promise<CorrectionResult> {
  const begun = await apiFetch(companyPath(slug, "corrections/challenge"), { method: "POST", sessionToken: token });
  if (!isRecord(begun) || typeof begun["challenge"] !== "string") throw new ApiError("invalid_response", 200);
  const challenge = begun["challenge"];

  const signature = await signWithPhone("Confirme que es usted para pedir la corrección", challenge, "correction:");
  try {
    const sent = await apiFetch(companyPath(slug, "corrections"), { method: "POST", sessionToken: token, body: { challenge, signature, ...ask } });
    return { kind: "sent", week: weekFrom(isRecord(sent) ? sent["week"] : null) };
  } catch (error) {
    const refused = refusal(error, "correction_rejected");
    if (refused === null) throw error;
    return { kind: "refused", reason: refused.reason };
  }
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function dayAndMonth(date: string): [number, string] {
  const [, month = "1", day = "1"] = date.split("-");
  return [Number(day), MONTHS[Number(month) - 1] ?? ""];
}

/** «30 nov a 6 dic», or «2 a 8 nov» within one month. */
export function rangeLabel({ start, end }: { start: string; end: string }): string {
  const [startDay, startMonth] = dayAndMonth(start);
  const [endDay, endMonth] = dayAndMonth(end);
  return startMonth === endMonth ? `${String(startDay)} a ${String(endDay)} ${endMonth}` : `${String(startDay)} ${startMonth} a ${String(endDay)} ${endMonth}`;
}

export function clockLabel(time: string): string {
  return time.replace(/^0(\d)/, "$1");
}

const ABSENCES: Partial<Record<string, string>> = { vacation: "Vacaciones", leave: "Permiso" };

/** A day in one line: its first and last mark, or why it has none. */
export function dayLine(day: WeekDay): string {
  const first = day.marks.at(0);
  const last = day.marks.at(-1);
  if (first !== undefined && last !== undefined) {
    if (day.missingEnd) return "Falta la salida";
    return last.type === "end" ? `${clockLabel(first.time)} a ${clockLabel(last.time)}` : `Desde las ${clockLabel(first.time)}`;
  }
  if (day.holiday === true) return "Festivo";
  if (day.absence !== null) return ABSENCES[day.absence] ?? "Ausencia justificada";
  if (day.restDay) return "Descanso";
  return day.uncovered ? "Sin marcas" : "—";
}

/** The minutes agreed for a day: none on a holiday, which nobody owes, worked or not. */
export function agreedMinutes(day: WeekDay): number {
  return day.holiday === true ? 0 : day.scheduledMinutes;
}

/**
 * Semana opens on the week that ended, the one to confirm; when it has no marks at all (nothing to agree with), on the
 * next one instead: this week, where today's marks are. It stays one tap back. Null: stay.
 */
export function openingWeek(week: Week): string | null {
  return week.days.every((day) => day.marks.length === 0) ? week.next : null;
}
