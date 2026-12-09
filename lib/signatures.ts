import type { WorkerSession } from "../types/worker";
import { ApiError, apiFetch } from "./api";
import { isRecord } from "./guards";

/* «Mis firmas» (docs/api/firmas.md §2 and §4 in the backend): what the person signed with their key. */

export interface Acta {
  id: string;
  kind: string;
  kindLabel: string;
  title: string;
  folio: string;
  signedAt: string;
  method: string;
  traced: boolean;
  verificationCode: string;
}

export interface SignedMark {
  id: string;
  type: keyof typeof MARK_NAMES;
  day: string;
  time: string;
  at: string;
  method: string;
  review: "verified" | "incorrect" | null;
}

export interface SignedCorrection {
  id: string;
  type: string;
  day: string;
  status: string;
  requestedAt: string;
}

export interface Page<T> {
  items: T[];
  nextPage: number | null;
}

/** As Mi semana names them (`MARK_NAMES` in week-words). */
const MARK_NAMES = { start: "Entrada", break_start: "Salida a comer", break_end: "Regreso de comer", end: "Salida" } as const;

const DISPLAY_ZONE = "America/Mexico_City";
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function isActa(value: unknown): value is Acta {
  return isRecord(value) && typeof value["id"] === "string" && typeof value["kind"] === "string" && typeof value["kindLabel"] === "string"
    && typeof value["title"] === "string" && typeof value["folio"] === "string" && typeof value["signedAt"] === "string"
    && typeof value["method"] === "string" && typeof value["traced"] === "boolean" && typeof value["verificationCode"] === "string";
}

function isMarkType(value: unknown): value is SignedMark["type"] {
  return typeof value === "string" && Object.hasOwn(MARK_NAMES, value);
}

function isMark(value: unknown): value is SignedMark {
  return isRecord(value) && typeof value["id"] === "string" && isMarkType(value["type"]) && typeof value["day"] === "string"
    && typeof value["time"] === "string" && typeof value["at"] === "string" && typeof value["method"] === "string"
    && (value["review"] === null || value["review"] === "verified" || value["review"] === "incorrect");
}

function isCorrection(value: unknown): value is SignedCorrection {
  return isRecord(value) && typeof value["id"] === "string" && typeof value["type"] === "string" && typeof value["day"] === "string"
    && typeof value["status"] === "string" && typeof value["requestedAt"] === "string";
}

async function page<T>(session: WorkerSession, rest: string, key: string, guard: (value: unknown) => value is T): Promise<Page<T>> {
  const read = await apiFetch(`/companies/${encodeURIComponent(session.slug)}/${rest}`, { sessionToken: session.token });
  const list = isRecord(read) ? read[key] : null;
  const next = isRecord(read) ? read["nextPage"] : undefined;
  if (!Array.isArray(list) || !(next === null || typeof next === "number")) throw new ApiError("invalid_response", 200);
  const items: T[] = [];
  for (const item of list) {
    if (!guard(item)) throw new ApiError("invalid_response", 200);
    items.push(item);
  }
  return { items, nextPage: next };
}

export function fetchActas(session: WorkerSession, at: number): Promise<Page<Acta>> {
  return page(session, `signatures?page=${String(at)}`, "actas", isActa);
}

export function fetchSignedMarks(session: WorkerSession, at: number): Promise<Page<SignedMark>> {
  return page(session, `marks/signed?page=${String(at)}`, "marks", isMark);
}

export function fetchCorrections(session: WorkerSession, at: number): Promise<Page<SignedCorrection>> {
  return page(session, `corrections?page=${String(at)}`, "corrections", isCorrection);
}

function local(at: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: DISPLAY_ZONE, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(new Date(at));
  const field = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  return { year: field("year"), month: field("month"), day: field("day") };
}

/** «7 dic»: the day something was signed, in Mexico City. */
export function shortDate(at: string): string {
  const { month, day } = local(at);
  return `${String(day)} ${(MONTHS[month - 1] ?? "").slice(0, 3)}`;
}

export type DocumentIcon = "signature" | "calendar" | "document" | "clock";

/** The sign and the line under an acta in Mis firmas: what kind it is and its day («Acuerdo · 1 dic»). */
export function actaLine(acta: Acta): { icon: DocumentIcon; line: string } {
  const day = shortDate(acta.signedAt);
  switch (acta.kind) {
    case "attendance.agreement":
      return { icon: "signature", line: `Acuerdo · ${day}` };
    case "attendance.week":
      return { icon: "calendar", line: `Semana · firmada el ${day}` };
    case "onboarding.contract":
      return { icon: "document", line: `Contrato · acuse del ${day}` };
    default:
      return { icon: "document", line: `${acta.kindLabel} · ${day}` };
  }
}

/** «Corrección · pedida el 2 dic». */
export function correctionLine(correction: SignedCorrection): string {
  return `Corrección · pedida el ${shortDate(correction.requestedAt)}`;
}

function shortDay(date: string): { day: number; month: string } {
  const { month, day } = dateParts(date);
  return { day, month: (MONTHS[month - 1] ?? "").slice(0, 3) };
}

/** A week's answer keeps its Monday in its title («… de la semana del 2026-11-30»): the person reads «del 30 nov al 6 dic». */
export function actaTitle(acta: Pick<Acta, "kind" | "title">): string {
  const match = /^(.*semana del )(\d{4})-(\d{2})-(\d{2})$/.exec(acta.title);
  if (acta.kind !== "attendance.week" || match === null) return acta.title;
  const [, words = "", year = "0", month = "1", day = "1"] = match;
  const sunday = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day) + 6)).toISOString().slice(0, 10);
  const from = shortDay(`${year}-${month}-${day}`);
  const to = shortDay(sunday);
  return from.month === to.month
    ? `${words}${String(from.day)} al ${String(to.day)} ${to.month}`
    : `${words}${String(from.day)} ${from.month} al ${String(to.day)} ${to.month}`;
}

/** «Trazo y su llave»: how the acta was signed, as the printed acta says it. */
export function actaHow(acta: Pick<Acta, "method" | "traced">): string {
  const how: Partial<Record<string, string>> = { app_key: "Su llave", worker_key: "Su llave de acceso", account_key: "Su llave de acceso", badge: "Su gafete" };
  const key = how[acta.method] ?? "Su llave";
  return acta.traced ? `Trazo y ${key.charAt(0).toLowerCase()}${key.slice(1)}` : key;
}

function dateParts(date: string): { year: number; month: number; day: number; weekday: string } {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return { year, month, day, weekday: WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? "" };
}

/** «Corrección del lunes 30». */
export function correctionTitle(correction: SignedCorrection): string {
  const { weekday, day } = dateParts(correction.day);
  return `Corrección del ${weekday} ${String(day)}`;
}

export const CORRECTION_STATUS: Partial<Record<string, { label: string; tone: "warning" | "success" | "danger" }>> = {
  pending: { label: "En revisión", tone: "warning" },
  approved: { label: "Aprobada", tone: "success" },
  rejected: { label: "Rechazada", tone: "danger" },
};

const MARK_HOW: Partial<Record<string, string>> = {
  // The method says how it was proved, not where it fell: a mark outside the zone that RH allows and flags has the same one,
  // so «en zona» would not be true (the API says nothing of the zone; `firmas.md` §4).
  qr_and_geofence: "QR del centro · con su ubicación",
  qr: "QR del centro",
  geofence: "con su ubicación",
  remote: "a distancia",
  field: "en campo",
  field_unlocated: "en campo, sin ubicación",
  trusted_browser: "desde el navegador",
};

function evidence(mark: SignedMark): string {
  if (mark.method === "offline_qr" || mark.method === "offline_declared") {
    const review = mark.review === "verified" ? "verificada" : mark.review === "incorrect" ? "no coincidió" : "por revisar";
    return `sin internet · ${review}`;
  }
  return MARK_HOW[mark.method] ?? "con su llave";
}

function dayBefore(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

/** «Hoy 18:24 · con su ubicación», «Ayer 15:02 · QR del centro · con su ubicación», the hour alone under an older day. */
export function markHow(mark: SignedMark, today: string): string {
  const day = mark.day === today ? "Hoy " : mark.day === dayBefore(today) ? "Ayer " : "";
  return `${day}${markTime(mark)} · ${evidence(mark)}`;
}

export function markName(mark: SignedMark): string {
  return MARK_NAMES[mark.type];
}

export function markTime(mark: SignedMark): string {
  return mark.time.replace(/^0(\d)/, "$1");
}

export type DocumentItem = { kind: "acta"; acta: Acta } | { kind: "correction"; correction: SignedCorrection };

export interface Section<T> {
  title: string;
  items: T[];
}

function itemAt(item: DocumentItem): string {
  return item.kind === "acta" ? item.acta.signedAt : item.correction.requestedAt;
}

function capitalized(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function grouped<T>(items: readonly T[], title: (item: T) => string): Section<T>[] {
  const sections: Section<T>[] = [];
  for (const item of items) {
    const name = title(item);
    const last = sections.at(-1);
    if (last?.title === name) last.items.push(item);
    else sections.push({ title: name, items: [item] });
  }
  return sections;
}

/** The Documentos tab: actas and corrections by month, the newest first. */
export function documentSections(actas: readonly Acta[], corrections: readonly SignedCorrection[]): Section<DocumentItem>[] {
  const items: DocumentItem[] = [
    ...actas.map((acta): DocumentItem => ({ kind: "acta", acta })),
    ...corrections.map((correction): DocumentItem => ({ kind: "correction", correction })),
  ].sort((a, b) => Date.parse(itemAt(b)) - Date.parse(itemAt(a)));
  const today = local(new Date().toISOString());
  return grouped(items, (item) => {
    const { year, month } = local(itemAt(item));
    const name = capitalized(MONTHS[month - 1] ?? "");
    return year === today.year ? name : `${name} de ${String(year)}`;
  });
}

/** The Marcas tab: marks by day, «Hoy, lunes 8» first; a day of another month says its month. */
export function markSections(marks: readonly SignedMark[], today: string): Section<SignedMark>[] {
  const now = dateParts(today);
  return grouped(marks, (mark) => {
    const { year, month, day, weekday } = dateParts(mark.day);
    if (mark.day === today) return `Hoy, ${weekday} ${String(day)}`;
    const name = `${capitalized(weekday)} ${String(day)}`;
    if (month === now.month && year === now.year) return name;
    return year === now.year ? `${name} de ${MONTHS[month - 1] ?? ""}` : `${name} de ${MONTHS[month - 1] ?? ""} de ${String(year)}`;
  });
}

/** «7 dic 2026 · 9:01»: when an acta was signed, in Mexico City. */
export function signedStamp(at: string): string {
  const { year } = local(at);
  const time = new Intl.DateTimeFormat("es-MX", { timeZone: DISPLAY_ZONE, hour: "numeric", minute: "2-digit", hourCycle: "h23" }).format(new Date(at));
  return `${shortDate(at)} ${String(year)} · ${time.replace(/^0(\d)/, "$1")}`;
}

/** Today in Mexico City, as `Y-m-d`. */
export function todayDate(now: Date): string {
  const { year, month, day } = local(now.toISOString());
  return `${String(year)}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
