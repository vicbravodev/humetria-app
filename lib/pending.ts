import type { HomeSection } from "../types/worker";
import { isRecord } from "./guards";

/** The sections whose pending work this version does in the app (`jornada.md` §5); Gastos after the rest (GV2Pendientes). */
const IN_APP = ["onboarding", "attendance", "vacations", "expenses"] as const;

/** What waits of Gastos, as the home's section `expenses` brings it in `detail` (docs/api/gastos.md §1.1). */
export interface ExpensesPending {
  missingReceipts: number;
  missingTotal: string;
  missingFirst: { category: string; amount: string } | null;
  /** The advances handed and being proven. */
  advances: { id: string; reason: string; left: string }[];
  /** The team's requests that wait for the person as a manager: answered on the web portal, at `teamUrl`. */
  teamWaiting: number;
  teamUrl: string | null;
}

export interface PendingItem {
  key: string;
  label: string;
  description: string;
  pending: number;
  opens: { in: "app" } | { in: "web"; url: string };
  /** Gastos alone: what its cards show. */
  expenses?: ExpensesPending;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isAdvance(value: unknown): value is ExpensesPending["advances"][number] {
  return isRecord(value) && typeof value["id"] === "string" && typeof value["reason"] === "string" && typeof value["left"] === "string";
}

function isMissingFirst(value: unknown): value is ExpensesPending["missingFirst"] {
  return value === null || (isRecord(value) && typeof value["category"] === "string" && typeof value["amount"] === "string");
}

function expensesOf(detail: unknown): ExpensesPending | null {
  if (!isRecord(detail)) return null;
  const { missingReceipts, missingTotal, missingFirst, advances, teamWaiting, teamUrl } = detail;
  if (!isCount(missingReceipts) || typeof missingTotal !== "string" || !isMissingFirst(missingFirst) || !Array.isArray(advances) || !isCount(teamWaiting)) return null;
  if (teamUrl !== null && typeof teamUrl !== "string") return null;
  const listed: ExpensesPending["advances"] = [];
  for (const advance of advances) {
    if (!isAdvance(advance)) return null;
    listed.push({ id: advance.id, reason: advance.reason, left: advance.left });
  }
  return { missingReceipts, missingTotal, missingFirst, advances: listed, teamWaiting, teamUrl };
}

/** What the cards of Gastos count: each receipt missing, each advance to prove, and the team's when it has its address. */
function expensesCount(expenses: ExpensesPending): number {
  return expenses.missingReceipts + expenses.advances.length + (expenses.teamUrl === null ? 0 : expenses.teamWaiting);
}

/** Gastos, by its detail: nothing when the detail is not the server's, so the tab never counts a card it cannot show. */
function expensesItem(section: HomeSection): PendingItem | null {
  const expenses = expensesOf(section.detail);
  if (expenses === null) return null;
  const pending = expensesCount(expenses);
  if (pending === 0) return null;
  return { key: section.key, label: section.label, description: section.description, pending, opens: { in: "app" }, expenses };
}

function count(section: HomeSection): number {
  const { pending } = section;
  return typeof pending === "number" && Number.isInteger(pending) && pending > 0 ? pending : 0;
}

function opens(section: HomeSection): PendingItem["opens"] | null {
  if (IN_APP.some((key) => key === section.key)) return { in: "app" };
  return typeof section.externalUrl === "string" ? { in: "web", url: section.externalUrl } : null;
}

function rank(item: PendingItem): number {
  const index = IN_APP.findIndex((key) => key === item.key);
  return index === -1 ? IN_APP.length : index;
}

/** What waits for the person: the app's own first, in a fixed order, then what opens in the browser. */
export function pendingItems(sections: readonly HomeSection[]): PendingItem[] {
  const items: PendingItem[] = [];
  for (const section of sections) {
    if (section.key === "expenses") {
      const expenses = expensesItem(section);
      if (expenses !== null) items.push(expenses);
      continue;
    }
    const pending = count(section);
    const target = opens(section);
    if (pending === 0 || target === null) continue;
    items.push({ key: section.key, label: section.label, description: section.description, pending, opens: target });
  }
  return items.sort((a, b) => rank(a) - rank(b));
}

export function pendingTotal(sections: readonly HomeSection[]): number {
  return pendingItems(sections).reduce((total, item) => total + item.pending, 0);
}
