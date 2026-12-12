import type { BadgeTone } from "./components/Badge";
import type { ExpenseAttention, ExpenseRow } from "./expenses";
import { toCents } from "./expense-form";
import { dateSpan } from "./vacation-words";

/** Pesos as Mexico writes them: «$1,500.50». What is not an amount stays as it came. */
export function money(amount: string): string {
  const cents = toCents(amount);
  if (cents === null) return amount;
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `$${whole}.${String(cents % 100).padStart(2, "0")}`;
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
