import type { WorkerSession } from "../types/worker";
import { ApiError, apiFetch } from "./api";
import { isRecord } from "./guards";
import { withProof } from "./proof";

/* «Mis avisos» (docs/api/firmas.md §3 in the backend): which notices also arrive by WhatsApp, as in the portal. */

export interface NoticeTopic {
  topic: string;
  label: string;
  muted: boolean;
  canMute: boolean;
}

export interface Notices {
  /** The last four digits of the mobile; null without one, and then its notices arrive by email. */
  mobileEnding: string | null;
  topics: NoticeTopic[];
}

/** What each topic sends, and why one cannot be muted: the portal's words (resources/js/lib/notice-topics.ts). */
const TOPIC_COPY: Partial<Record<string, { about: string; locked: string | null }>> = {
  attendance: { about: "Semana por confirmar, salida sin registrar y correcciones. La respuesta a una objeción llega siempre.", locked: null },
  leave: { about: "Respuesta a sus solicitudes, días disponibles y días por vencer.", locked: null },
  expenses: { about: "Anticipos, reembolsos, comprobantes y pagos. Un plazo vencido o un saldo por devolver llega siempre.", locked: null },
  approvals: { about: "Solicitudes de vacaciones y gastos de su equipo.", locked: "Hay una decisión pendiente de un jefe" },
  documents: { about: "Política por confirmar, evaluación de su puesto y teletrabajo.", locked: "Piden acuse con plazo legal" },
  survey_results: { about: "Lo que hará la empresa a partir de la encuesta de clima.", locked: null },
  wellbeing: { about: "Un aviso privado de RH en su portal personal.", locked: "Puede ser un aviso de apoyo de RH" },
  onboarding: { about: "Documentos por subir, contrato y su primer día.", locked: "Tiene documentos y fecha de ingreso" },
  survey_invitations: { about: "NOM-035, Ley Silla, clima y encuestas propias, con su enlace personal.", locked: "La NOM-035 tiene plazos" },
};

/** The line under a topic: what it sends, or why it always arrives. */
export function topicLine(topic: NoticeTopic): string | null {
  const copy = TOPIC_COPY[topic.topic];
  if (copy === undefined) return null;
  return !topic.canMute && copy.locked !== null ? `${copy.locked}.` : copy.about;
}

function isTopic(value: unknown): value is NoticeTopic {
  return isRecord(value) && typeof value["topic"] === "string" && typeof value["label"] === "string" && typeof value["muted"] === "boolean"
    && typeof value["canMute"] === "boolean";
}

function notices(read: unknown): Notices {
  if (!isRecord(read)) throw new ApiError("invalid_response", 200);
  const ending = read["mobileEnding"];
  const list = read["topics"];
  if (!(ending === null || typeof ending === "string") || !Array.isArray(list)) throw new ApiError("invalid_response", 200);
  const topics: NoticeTopic[] = [];
  for (const topic of list) {
    if (!isTopic(topic)) throw new ApiError("invalid_response", 200);
    topics.push(topic);
  }
  return { mobileEnding: ending, topics };
}

function path(slug: string): string {
  return `/companies/${encodeURIComponent(slug)}/notices`;
}

export async function fetchNotices(session: WorkerSession): Promise<Notices> {
  return notices(await apiFetch(path(session.slug), { sessionToken: session.token }));
}

/** Saves the topics the person muted; the server asks for a recent proof, so the face or the finger once. */
export async function saveNotices(session: WorkerSession, muted: readonly string[], onRenewed: (session: WorkerSession) => Promise<void>): Promise<Notices> {
  const saved = await withProof(session, (token) => apiFetch(path(session.slug), { method: "PUT", sessionToken: token, body: { muted: [...muted] } }), onRenewed);
  return notices(saved);
}
