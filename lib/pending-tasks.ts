import { dayPlan, type Day } from "./day";
import { daySummary, hoursClock } from "./day-summary";
import { advanceTask, missingTask, teamTask } from "./expense-words";
import type { ExpensesPending, PendingItem } from "./pending";

export type TaskIcon = "clock" | "calendar" | "folder" | "umbrella" | "receipt" | "external";
export type TaskRoute = "/week" | "/onboarding" | "/vacations" | "/expenses" | `/expenses/${string}`;

/** One card of Pendientes: what waits, said in a line, with its own button. */
export interface PendingTask {
  key: string;
  icon: TaskIcon;
  /** When or where: «Hoy», «Su semana», «Mi ingreso». */
  kicker: string;
  head: string;
  body: string;
  action: string;
  primary: boolean;
  tone: "brand" | "warn";
  opens: { in: "mark"; type: "end" } | { in: "app"; route: TaskRoute } | { in: "web"; url: string };
}

/** The week that waits, in minutes: what was worked and what was agreed. */
export interface WeekTotals {
  worked: number;
  scheduled: number;
}

/** «36:01 de 40 h · faltan 3:59». */
function totalsLine({ worked, scheduled }: WeekTotals): string {
  const agreed = scheduled % 60 === 0 ? String(scheduled / 60) : hoursClock(scheduled);
  const line = `${hoursClock(worked)} de ${agreed} h`;
  return worked < scheduled ? `${line} · faltan ${hoursClock(scheduled - worked)}` : line;
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many.replace("#", String(count));
}

/** Today's exit, while the person works and may mark it: the exit is what the day waits for. */
function dayTask(day: Day | null, now: Date, hours: boolean): PendingTask | null {
  if (day === null || !day.next.includes("end")) return null;
  const plan = dayPlan(day, now);
  if (plan.state !== "working") return null;
  const head = daySummary(day, now, null)?.head ?? "";
  const due = head.startsWith("Sale a las ") ? `Su salida es a las ${head.slice("Sale a las ".length)}.` : `${head}.`;
  return {
    key: "day",
    icon: "clock",
    kicker: "Hoy",
    head: "Marcar su salida",
    body: hours ? `${plan.detail ?? ""}. ${due}` : `${plan.detail ?? ""}.`,
    action: "Marcar salida",
    primary: true,
    tone: "brand",
    opens: { in: "mark", type: "end" },
  };
}

function sectionTask(item: PendingItem, week: WeekTotals | null): PendingTask {
  if (item.opens.in === "web") {
    return { key: item.key, icon: "external", kicker: "En el navegador", head: item.label, body: item.description, action: "Abrir", primary: false, tone: "brand", opens: item.opens };
  }
  const base = { key: item.key, primary: false, tone: "brand" as const };
  switch (item.key) {
    case "attendance": {
      const range = item.description.replace(/^Del /, "del ");
      return {
        ...base,
        icon: "calendar",
        kicker: "Su semana",
        head: plural(item.pending, "Confirmar la semana pasada", "Confirmar # semanas"),
        body: item.pending > 1 ? `La más nueva: ${range}` : week === null ? item.description : `${range.replace(/^del /, "")} · ${totalsLine(week)}`,
        action: "Revisar y confirmar",
        tone: "warn",
        opens: { in: "app", route: "/week" },
      };
    }
    case "onboarding":
      return {
        ...base,
        icon: "folder",
        kicker: "Mi ingreso",
        head: plural(item.pending, "Falta 1 documento", "Faltan # documentos"),
        body: item.description,
        action: "Completar expediente",
        opens: { in: "app", route: "/onboarding" },
      };
    default:
      return {
        ...base,
        icon: "umbrella",
        kicker: "Vacaciones",
        head: plural(item.pending, "1 solicitud espera su respuesta", "# solicitudes esperan su respuesta"),
        body: item.description,
        action: "Revisar",
        opens: { in: "app", route: "/vacations" },
      };
  }
}

/** Gastos as cards (GV2Pendientes): the receipts missing open «Mis gastos», each advance opens itself, the team's the browser. */
function expensesTasks(expenses: ExpensesPending): PendingTask[] {
  const base = { primary: false, tone: "brand" as const };
  const tasks: PendingTask[] = [];
  const missing = missingTask(expenses);
  if (missing !== null) {
    tasks.push({ ...base, key: "expenses-missing", icon: "receipt", kicker: "Mis gastos", head: missing.title, body: missing.line, action: missing.action, tone: "warn", opens: { in: "app", route: "/expenses" } });
  }
  for (const advance of expenses.advances) {
    const task = advanceTask(advance);
    tasks.push({ ...base, key: `expenses-advance-${advance.id}`, icon: "receipt", kicker: "Anticipo", head: task.title, body: task.line, action: task.action, opens: { in: "app", route: `/expenses/${advance.id}` } });
  }
  if (expenses.teamWaiting > 0 && expenses.teamUrl !== null) {
    const team = teamTask(expenses.teamWaiting);
    tasks.push({ ...base, key: "expenses-team", icon: "external", kicker: "En el navegador", head: team.title, body: team.line, action: team.action, opens: { in: "web", url: expenses.teamUrl } });
  }
  return tasks;
}

/**
 * Pendientes as cards: today's exit first, then what the app does, then what opens in the browser. `hours`: whether the hours
 * may show now (Hoy hides them until a recent proof); without them the exit says only when the person came in, and the week
 * to confirm only its dates. `lastWeek`: the hours of the week that waits, when it is the only one.
 */
export function pendingTasks(items: readonly PendingItem[], day: Day | null, now: Date, hours: boolean, lastWeek: WeekTotals | null = null): PendingTask[] {
  const today = dayTask(day, now, hours);
  const week = hours ? lastWeek : null;
  return [...(today === null ? [] : [today]), ...items.flatMap((item) => (item.expenses === undefined ? [sectionTask(item, week)] : expensesTasks(item.expenses)))];
}
