import type { BadgeTone } from "./components/Badge";
import { addDays } from "./calendar";
import type { Draft, DraftReceipt, ExpenseAttention, ExpenseDetail, ExpenseLine, ExpenseRow } from "./expenses";
import { pesos, toCents } from "./expense-form";
import { dateSpan } from "./vacation-words";

/** Pesos as Mexico writes them: «$1,500.50». What is not an amount stays as it came. */
export function money(amount: string): string {
  const cents = toCents(amount);
  if (cents === null) return amount;
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `$${whole}.${String(cents % 100).padStart(2, "0")}`;
}

/** An amount in a box (GV2Anticipo «El resultado»): «$5,000» in whole pesos, «$4,350.50» with its cents. */
export function wholeMoney(amount: string): string {
  const said = money(amount);
  return said.endsWith(".00") ? said.slice(0, -3) : said;
}

/**
 * What accounting accepted of an expense, when it was less than asked («Aceptado hasta el tope»): said in words so the person
 * does not do the sum. Nothing while it is not accepted, or when all of it was.
 */
export function acceptedNote(amount: string, accepted: string | null): string | null {
  if (accepted === null) return null;
  const asked = toCents(amount);
  const given = toCents(accepted);
  if (asked === null || given === null || given >= asked) return null;
  return `Se aceptaron ${money(accepted)} de ${money(amount)}. La diferencia la cubre usted.`;
}

/**
 * What will be paid of a reimbursement, once accounting accepted every expense: what was asked less what it did not accept of
 * each one, as the server pays it (ProofClosing::toPay). Nothing while an expense is in review or rejected, or an amount does
 * not read: then the card keeps what was asked.
 */
export function toPay(amount: string, lines: readonly Pick<ExpenseLine, "amount" | "status" | "accepted" | "phase">[]): string | null {
  const actual = lines.filter((line) => line.phase === "actual");
  const asked = toCents(amount);
  if (asked === null || actual.length === 0 || actual.some((line) => line.status !== "accepted")) return null;
  let paid = asked;
  for (const line of actual) {
    if (line.accepted === null) continue;
    const of = toCents(line.amount);
    const given = toCents(line.accepted);
    if (of === null || given === null) return null;
    paid -= of - given;
  }
  return pesos(paid);
}

/** What accounting decided of an expense, at the end of its row: green accepted, amber accepted in part, red rejected. */
export function lineVerdict(line: Pick<ExpenseLine, "status" | "amount" | "accepted">): { text: string; tone: "ok" | "warn" | "danger" } | null {
  if (line.status === "rejected") return { text: "Rechazado", tone: "danger" };
  if (line.status !== "accepted") return null;
  return acceptedNote(line.amount, line.accepted) === null ? { text: "Aceptado", tone: "ok" } : { text: "Aceptado en parte", tone: "warn" };
}

/** «Reembolso · $3,350.00 · 28 al 29 de octubre de 2026». */
export function rowSubtitle(row: ExpenseRow): string {
  return `${row.kindLabel} · ${money(row.amount)} · ${dateSpan(row.startsOn, row.endsOn)}`;
}

export const EXPENSE_STATUS_TONE: Partial<Record<string, BadgeTone>> = {
  awaiting_manager: "warning",
  awaiting_accounting: "warning",
  in_review: "warning",
  released: "warning",
  approved: "success",
  settled: "success",
  rejected: "danger",
  cancelled: "muted",
};

/** One thing that waits for the person, in a line: all of them are resolved on the web portal. */
export function attentionLine(item: Pick<ExpenseAttention, "kind" | "reason" | "rejected" | "owed">): string {
  if (item.kind === "overdue") return `Anticipo vencido sin comprobar: ${item.reason}`;
  if (item.kind === "prove") return `Anticipo por comprobar: ${item.reason}`;
  if (item.kind === "return") return `Por devolver ${money(item.owed ?? "")} de «${item.reason}»`;
  const count = item.rejected === 1 ? "1 comprobante rechazado" : `${String(item.rejected)} comprobantes rechazados`;
  return `${count} en «${item.reason}»`;
}

/** What proves a line, as the person knows it. */
export function receiptsWords(receipts: readonly string[]): string {
  if (receipts.includes("xml")) return receipts.includes("pdf") ? "Factura (XML y PDF)" : "Factura (XML)";
  if (receipts.includes("pdf")) return "PDF";
  if (receipts.includes("photo")) return "Foto";
  return "Sin comprobante";
}

/* Gastos v2: the words of «Mis gastos», «Por enviar», «Por subir» and «Pendientes». */

const SAID: Record<string, string> = {
  awaiting_manager: "Con su jefe",
  awaiting_accounting: "Con contabilidad",
  released: "Entregado",
  in_review: "En revisión",
  rejected: "Rechazado",
  cancelled: "Cancelado",
};

const SAID_OF: Record<string, Partial<Record<string, string>>> = {
  reimbursement: { approved: "Por pagar", settled: "Pagado" },
  advance: { approved: "Por devolver", settled: "Comprobado" },
};

/**
 * A state as the design says it, in the masculine of «gasto» and «anticipo» (D15): by its code and the kind of request; the
 * server's «Vencido» as it comes, and its words for a state the app does not know.
 */
export function statusWords(request: Pick<ExpenseRow, "status" | "kind" | "statusLabel">): string {
  if (request.statusLabel === "Vencido") return request.statusLabel;
  return SAID_OF[request.kind]?.[request.status] ?? SAID[request.status] ?? request.statusLabel;
}

const SHORT_MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function parts(date: string): [number, number, number] {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return [year, month, day];
}

/** «30 oct»; «8 dic 2025» when it is not this year (`today`'s). */
export function shortDay(date: string, today: string): string {
  const [year, month, day] = parts(date);
  const said = `${String(day)} ${SHORT_MONTHS[month - 1] ?? ""}`;
  return year === parts(today)[0] ? said : `${said} ${String(year)}`;
}

/** «8 dic», «del 8 al 9 dic», «del 30 oct al 2 nov»: the month said once when both days share it (D13). */
export function shortSpan(startsOn: string, endsOn: string, today: string): string {
  if (startsOn === endsOn) return shortDay(startsOn, today);
  const [startYear, startMonth, startDay] = parts(startsOn);
  const [endYear, endMonth] = parts(endsOn);
  const start = startYear === endYear && startMonth === endMonth ? String(startDay) : shortDay(startsOn, today);
  return `del ${start} al ${shortDay(endsOn, today)}`;
}

/** An expense in «Por enviar»: «Hospedaje · 30 oct». */
export function draftLine(draft: Pick<Draft, "category" | "spentOn">, today: string): string {
  return `${draft.category} · ${shortDay(draft.spentOn, today)}`;
}

/** What proves an expense, in a badge (D16): none without receipt («Falta comprobante» is its own mark). */
export function receiptBadge(receipt: DraftReceipt | null): string | null {
  if (receipt === "xml") return "XML";
  if (receipt === "pdf") return "PDF";
  if (receipt === "photo") return "Foto";
  return null;
}

/** Under «Por enviar»: «2 gastos · 1 sin comprobante». */
export function pendingFooter(count: number, missing: number): string {
  const expenses = `${String(count)} ${count === 1 ? "gasto" : "gastos"}`;
  return missing === 0 ? expenses : `${expenses} · ${String(missing)} sin comprobante`;
}

/** «Pasa de su política por $500.00». */
export function overrunLine(excess: string): string {
  return `Pasa de su política por ${money(excess)}`;
}

/** Where an expense stands on the phone («Por subir»), and «Mis gastos» without signal. */
export const QUEUE_WORDS = {
  queued: "Por subir · Se sube solo al volver la señal",
  uploading: "Subiendo…",
  kept: "No se pudo subir",
  frozen: "Gastos está apagado en su centro",
  offline: "Sin señal: lo que agregue se sube al volver",
  noCopy: "Abra Mis gastos una vez con señal para poder guardar gastos sin ella",
};

/** «Quitar este teléfono» with expenses that did not go up: they go with the phone's key. */
export function unsentOnRemoval(count: number): string {
  return count === 1 ? "Tiene 1 gasto sin subir; se borrará." : `Tiene ${String(count)} gastos sin subir; se borrarán.`;
}

/** A request in «Enviados», under its reason: «$3,350.00 · del 28 al 29 oct». */
export function sentLine(row: Pick<ExpenseRow, "amount" | "startsOn" | "endsOn">, today: string): string {
  return `${money(row.amount)} · ${shortSpan(row.startsOn, row.endsOn, today)}`;
}

/** A card of «Pendientes»: what waits, a line with the facts, and where it goes. */
export interface ExpenseTask {
  title: string;
  line: string;
  action: string;
}

/** The expenses without receipt (the `detail` of the section `expenses` of the home, docs/api/gastos.md §1.1); null without any. */
export function missingTask(detail: { missingReceipts: number; missingTotal: string; missingFirst: { category: string; amount: string } | null }): ExpenseTask | null {
  const count = detail.missingReceipts;
  if (count <= 0) return null;
  if (count === 1) {
    const first = detail.missingFirst;
    return { title: "A 1 gasto le falta el comprobante", line: first === null ? money(detail.missingTotal) : `${first.category} · ${money(first.amount)}`, action: "Ver mis gastos" };
  }
  return { title: `A ${String(count)} gastos les falta el comprobante`, line: money(detail.missingTotal), action: "Ver mis gastos" };
}

/** An advance being proven, in «Pendientes». */
export function advanceTask(advance: { reason: string; left: string }): ExpenseTask {
  return { title: "Compruebe su anticipo", line: `${advance.reason} · faltan ${money(advance.left)} por comprobar`, action: "Comprobar anticipo" };
}

/** The day of an expense as the boards say it: «Hoy», «Ayer», then «8 dic». */
export function dayWords(date: string, today: string): string {
  if (date === today) return "Hoy";
  if (date === addDays(today, -1)) return "Ayer";
  return shortDay(date, today);
}

const RECEIPT_WORDS: Record<DraftReceipt, { list: string; short: string }> = {
  photo: { list: "Foto del ticket", short: "Foto" },
  xml: { list: "Factura XML", short: "Factura XML" },
  pdf: { list: "PDF", short: "PDF" },
};

/** What proves an expense: «Foto del ticket» in «Por enviar», «Foto» on sending and in a request; null without receipt. */
export function receiptWords(receipt: DraftReceipt | null, where: "list" | "short"): string | null {
  return receipt === null ? null : RECEIPT_WORDS[receipt][where];
}

const LINE_RECEIPTS: readonly DraftReceipt[] = ["xml", "pdf", "photo"];

/** What proves a line of a request, of what it has (`receipts`): its invoice first, then its PDF, then its photo. */
export function lineReceipt(receipts: readonly string[]): DraftReceipt | null {
  return LINE_RECEIPTS.find((kind) => receipts.includes(kind)) ?? null;
}

/** Under an expense's category: «Hoy · Foto del ticket»; the day alone without receipt. */
export function rowLine(spentOn: string, receipt: DraftReceipt | null, today: string, where: "list" | "short"): string {
  const proof = receiptWords(receipt, where);
  const day = dayWords(spentOn, today);
  return proof === null ? day : `${day} · ${proof}`;
}

function expensesCount(count: number): string {
  return `${String(count)} ${count === 1 ? "gasto" : "gastos"}`;
}

/** «del 8 y 9 dic», «del 8 al 10 dic», «del 30 nov y 2 dic»: the days of a reimbursement's expenses. */
function expenseDays(days: readonly string[], today: string): string | null {
  const unique = [...new Set(days)].sort();
  const first = unique[0];
  const last = unique.at(-1);
  if (first === undefined || last === undefined) return null;
  if (unique.length === 1) return `del ${shortDay(first, today)}`;
  if (unique.length > 2) return shortSpan(first, last, today);
  const [firstYear, firstMonth, firstDay] = parts(first);
  const [lastYear, lastMonth] = parts(last);
  const start = firstYear === lastYear && firstMonth === lastMonth ? String(firstDay) : shortDay(first, today);
  return `del ${start} y ${shortDay(last, today)}`;
}

/** Under the amount of a reimbursement sent: «3 gastos del 8 y 9 dic · enviado el 10 dic». */
export function sentSummary(sent: { days: readonly string[]; count?: number; askedOn: string }, today: string): string {
  const days = expenseDays(sent.days, today);
  const count = expensesCount(sent.count ?? sent.days.length);
  return `${days === null ? count : `${count} ${days}`} · enviado el ${shortDay(sent.askedOn, today)}`;
}

/** The stamp of «Pedir reembolso» and the words under it: how much, who reviews it first (when it could be read). */
export function sentStampWords(sent: { amount: string; count: number; approver: string | null }) {
  const manager = sent.approver === null ? "su jefe" : `su jefe, ${sent.approver}`;
  return {
    top: "REEMBOLSO · PEDIDO",
    title: "Reembolso pedido",
    body: `${money(sent.amount)} en ${expensesCount(sent.count)}. Primero lo revisa ${manager}; después, contabilidad.`,
    after: "Le avisamos cuando se lo paguen.",
  };
}

/**
 * Who has a reimbursement and when it moves on, only while the manager has it (D14: the server does not say since when; that
 * goes here once it does). Null otherwise.
 */
export function holderLine(request: Pick<ExpenseDetail["request"], "status" | "approver" | "escalationDays">): string | null {
  if (request.status !== "awaiting_manager" || request.approver === null) return null;
  const days = request.escalationDays;
  if (days === null) return `Lo tiene ${request.approver}.`;
  return `Lo tiene ${request.approver}. Si no responde en ${days === 1 ? "1 día hábil" : `${String(days)} días hábiles`}, pasa a quien sigue.`;
}

/** Under an advance asked, while the manager has it: who has it, and that accounting hands the money after. */
export function advanceHolderLine(request: Pick<ExpenseDetail["request"], "status" | "approver">): string | null {
  if (request.status !== "awaiting_manager" || request.approver === null) return null;
  return `Lo tiene ${request.approver}. Después, contabilidad le entrega el dinero y aquí dirá «Entregado».`;
}

const ASKED_LATER = {
  reimbursement: "Puede guardarlo: al pedir el reembolso le pedimos el porqué.",
  proof: "Puede guardarlo: al enviar la comprobación le pedimos el porqué.",
};

/**
 * While an expense is kept and its amount passes the policy (`excess`, from `overrunBy`): the cap it passed, its category's or
 * that of a ticket without invoice, and that why is asked when the reimbursement is asked, or when the proof of the advance is
 * sent (P14).
 */
export function policyNotice(facts: { amount: string; excess: string; categoryCap: string | null; category: string; perExpense: string | null }, when: "reimbursement" | "proof" = "reimbursement"): string {
  const later = ASKED_LATER[when];
  const amount = toCents(facts.amount);
  const excess = toCents(facts.excess);
  const passed = amount === null || excess === null ? null : amount - excess;
  const same = (cap: string | null) => cap !== null && toCents(cap) === passed;
  if (same(facts.categoryCap)) return `Su política acepta hasta ${money(facts.categoryCap ?? "")} por gasto de ${facts.category}. ${later}`;
  if (same(facts.perExpense)) return `Su política acepta hasta ${money(facts.perExpense ?? "")} por gasto sin factura. ${later}`;
  return `${overrunLine(facts.excess)}. ${later}`;
}

/* Advances (GV2Anticipo). */

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Under an advance asked: «Del 14 al 16 dic · pedido hoy». */
export function advanceAskedLine(request: { startsOn: string; endsOn: string; askedOn: string }, today: string): string {
  const asked = request.askedOn === today ? "hoy" : request.askedOn === addDays(today, -1) ? "ayer" : `el ${shortDay(request.askedOn, today)}`;
  return `${capitalized(shortSpan(request.startsOn, request.endsOn, today))} · pedido ${asked}`;
}

/** «Compruébelo antes del 30 dic.» */
export function proofDueLine(proofDueOn: string, today: string): string {
  return `Compruébelo antes del ${shortDay(proofDueOn, today)}.`;
}

/** «Falta el comprobante de Casetas.», each category once; null when none is missing. */
export function missingProofLine(categories: readonly string[]): string | null {
  const names = [...new Set(categories)];
  const last = names.pop();
  if (last === undefined) return null;
  return `Falta el comprobante de ${names.length === 0 ? last : `${names.join(", ")} y ${last}`}.`;
}

/**
 * The stamp of «Enviar comprobación» and the words under it: how much in how many expenses, of how much was given; when it
 * went past what was given, what is paid back if everything is accepted.
 */
export function proofStampWords(sent: { amount: string; count: number; released: string }) {
  const spent = toCents(sent.amount) ?? 0;
  const given = toCents(sent.released) ?? 0;
  const missing = spent - given;
  return {
    top: "COMPROBACIÓN · ENVIADA",
    title: "Comprobación enviada",
    body: `${money(sent.amount)} en ${expensesCount(sent.count)}, de un anticipo de ${money(sent.released)}. Contabilidad revisa cada comprobante.`,
    after: missing > 0 ? `Si acepta todo, le pagamos los ${money(`${String(Math.floor(missing / 100))}.${String(missing % 100).padStart(2, "0")}`)} que faltaron.` : null,
  };
}

/** The team's requests that wait for the person as a manager, in «Pendientes»: answered on the web portal. */
export function teamTask(count: number): ExpenseTask {
  const title = count === 1 ? "1 solicitud de su equipo espera su respuesta" : `${String(count)} solicitudes de su equipo esperan su respuesta`;
  return { title, line: count === 1 ? "Respóndala en el portal web de Humetría." : "Respóndalas en el portal web de Humetría.", action: "Abrir" };
}
