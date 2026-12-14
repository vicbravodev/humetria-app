import type { Day } from "../../lib/day";
import { pendingTasks } from "../../lib/pending-tasks";
import type { PendingItem } from "../../lib/pending";

const NOW = new Date("2026-12-09T20:00:00Z"); // 14:00 in Mexico City

function item(key: string, pending: number, web: string | null = null, description = `Detalle ${key}`): PendingItem {
  return { key, label: `Sección ${key}`, description, pending, opens: web === null ? { in: "app" } : { in: "web", url: web } };
}

function working(next: Day["next"] = ["break_start", "end"]): Day {
  return {
    center: "CEDIS",
    timezone: "America/Mexico_City",
    schedule: { start: "09:00", minutes: 480, lunchMinutes: 60, lunchCountedMinutes: 0, lunchRule: "discontinuous" },
    marks: [{ type: "start", time: "09:22", at: "2026-12-09T15:22:00Z" }],
    next,
  };
}

describe("pendingTasks", () => {
  it("puts today's exit first while the person works, with when it is due", () => {
    const [task] = pendingTasks([], working(), NOW, true);

    expect(task).toEqual({
      key: "day",
      icon: "clock",
      kicker: "Hoy",
      head: "Marcar su salida",
      body: "Entró a las 9:22. Su salida es a las 18:22.",
      action: "Marcar salida",
      primary: true,
      tone: "brand",
      opens: { in: "mark", type: "end" },
    });
  });

  it("keeps the hours out while they are hidden, as Hoy does", () => {
    expect(pendingTasks([], working(), NOW, false)[0]?.body).toBe("Entró a las 9:22.");
  });

  it("asks for no exit before the entry, on the break or once the day ended", () => {
    const before: Day = { ...working(["start"]), marks: [] };
    const onBreak: Day = { ...working(["break_end", "end"]), marks: [...working().marks, { type: "break_start", time: "13:00", at: "2026-12-09T19:00:00Z" }] };

    expect(pendingTasks([], before, NOW, true)).toEqual([]);
    expect(pendingTasks([], onBreak, NOW, true)).toEqual([]);
    expect(pendingTasks([], null, NOW, true)).toEqual([]);
    expect(pendingTasks([], working(["break_start"]), NOW, true)).toEqual([]);
  });

  it("says when the day is already complete", () => {
    const long: Day = { ...working(), marks: [{ type: "start", time: "08:00", at: "2026-12-09T14:00:00Z" }] };

    expect(pendingTasks([], long, new Date("2026-12-10T00:00:00Z"), true)[0]?.body).toBe("Entró a las 8:00. Ya cumplió su jornada.");
  });

  it("asks to confirm the week, amber, with its dates", () => {
    const [one] = pendingTasks([item("attendance", 1, null, "Del 30 nov al 6 dic")], null, NOW, true);
    const [two] = pendingTasks([item("attendance", 2, null, "Del 30 nov al 6 dic")], null, NOW, true);

    expect(one).toMatchObject({ icon: "calendar", kicker: "Su semana", head: "Confirmar la semana pasada", body: "Del 30 nov al 6 dic", action: "Revisar y confirmar", primary: false, tone: "warn", opens: { in: "app", route: "/week" } });
    expect(two).toMatchObject({ head: "Confirmar 2 semanas", body: "La más nueva: del 30 nov al 6 dic" });
  });

  it("adds last week's hours to its card when they may show (canvas «36:01 de 40 h · faltan 3:59»)", () => {
    const items = [item("attendance", 1, null, "Del 30 nov al 6 dic")];
    const short = { worked: 2161, scheduled: 2400 };

    expect(pendingTasks(items, null, NOW, true, short)[0]?.body).toBe("30 nov al 6 dic · 36:01 de 40 h · faltan 3:59");
    expect(pendingTasks(items, null, NOW, true, { worked: 2410, scheduled: 2400 })[0]?.body).toBe("30 nov al 6 dic · 40:10 de 40 h");
    expect(pendingTasks(items, null, NOW, false, short)[0]?.body).toBe("Del 30 nov al 6 dic");
    expect(pendingTasks([item("attendance", 2, null, "Del 30 nov al 6 dic")], null, NOW, true, short)[0]?.body).toBe("La más nueva: del 30 nov al 6 dic");
  });

  it("counts the documents of Mi ingreso", () => {
    const [one] = pendingTasks([item("onboarding", 1)], null, NOW, true);
    const [three] = pendingTasks([item("onboarding", 3)], null, NOW, true);

    expect(one).toMatchObject({ icon: "folder", kicker: "Mi ingreso", head: "Falta 1 documento", action: "Completar expediente", opens: { in: "app", route: "/onboarding" } });
    expect(three?.head).toBe("Faltan 3 documentos");
  });

  it("names the vacation requests of the team that wait", () => {
    const [task] = pendingTasks([item("vacations", 2)], null, NOW, true);

    expect(task).toMatchObject({ icon: "umbrella", kicker: "Vacaciones", head: "2 solicitudes esperan su respuesta", action: "Revisar", opens: { in: "app", route: "/vacations" } });
  });

  it("sends the rest to the browser, under the server's own words", () => {
    const [task] = pendingTasks([item("policy", 1, "https://humetria.com.mx/me/a/policy")], null, NOW, true);

    expect(task).toMatchObject({ icon: "external", kicker: "En el navegador", head: "Sección policy", body: "Detalle policy", action: "Abrir", primary: false, tone: "brand", opens: { in: "web", url: "https://humetria.com.mx/me/a/policy" } });
  });
});

describe("the cards of Gastos", () => {
  const expenses = {
    missingReceipts: 1,
    missingTotal: "250.00",
    missingFirst: { category: "Casetas", amount: "250.00" },
    advances: [{ id: "a-1", reason: "Feria industrial en León", left: "1650.00" }, { id: "a-2", reason: "Curso en Saltillo", left: "300.00" }],
    teamWaiting: 1,
    teamUrl: "https://humetria.com.mx/me/alba/expenses/team",
  };

  it("draws the missing receipts, each advance to prove and the team's, in that order", () => {
    const tasks = pendingTasks([{ ...item("expenses", 4), expenses }], null, NOW, true);

    expect(tasks).toEqual([
      { key: "expenses-missing", icon: "receipt", kicker: "Mis gastos", head: "A 1 gasto le falta el comprobante", body: "Casetas · $250.00", action: "Ver mis gastos", primary: false, tone: "warn", opens: { in: "app", route: "/expenses" } },
      { key: "expenses-advance-a-1", icon: "receipt", kicker: "Anticipo", head: "Compruebe su anticipo", body: "Feria industrial en León · faltan $1,650.00 por comprobar", action: "Comprobar anticipo", primary: false, tone: "brand", opens: { in: "app", route: "/expenses/a-1" } },
      { key: "expenses-advance-a-2", icon: "receipt", kicker: "Anticipo", head: "Compruebe su anticipo", body: "Curso en Saltillo · faltan $300.00 por comprobar", action: "Comprobar anticipo", primary: false, tone: "brand", opens: { in: "app", route: "/expenses/a-2" } },
      { key: "expenses-team", icon: "external", kicker: "En el navegador", head: "1 solicitud de su equipo espera su respuesta", body: "Respóndala en el portal web de Humetría.", action: "Abrir", primary: false, tone: "brand", opens: { in: "web", url: "https://humetria.com.mx/me/alba/expenses/team" } },
    ]);
  });

  it("draws only what waits", () => {
    const tasks = pendingTasks([{ ...item("expenses", 1), expenses: { ...expenses, missingReceipts: 0, missingFirst: null, advances: [], teamUrl: null } }], null, NOW, true);

    expect(tasks).toEqual([]);
  });
});
