import { doneMessage, doneTitle, markHow, nextLine, refusalMessage } from "../../lib/mark-messages";
import type { Evidence } from "../../lib/punch";
import type { NextMark } from "../../types/worker";

describe("mark messages", () => {
  it("says why a mark was refused, in words, with what to do", () => {
    expect(refusalMessage("outside_zone")).toBe(
      "Está fuera de la zona de su centro de trabajo. Acérquese e intente de nuevo. Si no puede, pida a Recursos Humanos una corrección de su marca.",
    );
    expect(refusalMessage("day_not_open")).toBe("Primero marque su entrada.");
    expect(refusalMessage("qr_other_center", "Oficinas")).toBe(
      "Ese código es del centro Oficinas. Escanee el de la pantalla de su centro. Si no puede, pida a Recursos Humanos una corrección de su marca.",
    );
    // The permission may well be given and the reading simply not come (indoors): it says both.
    expect(refusalMessage("no_location")).toBe(
      "Para marcar se necesita su ubicación en este momento. Revise que la ubicación esté encendida y permitida para Humetría, y vuelva a intentarlo en un lugar abierto. Si no puede, pida a Recursos Humanos una corrección de su marca.",
    );
    expect(refusalMessage("something_new")).toBe("No se pudo marcar. Intente de nuevo.");
  });

  it("says which mark was taken and at what time, and when RH will see it flagged", () => {
    const marks = [{ type: "start" as const, time: "09:00", date: "2026-11-09", clock: null }];

    expect(doneMessage(marks, null)).toBe("Listo: se registró su entrada a las 09:00.");
    expect(doneMessage(marks, "outside_zone")).toBe("Listo: se registró su entrada a las 09:00. Quedó fuera de zona y Recursos Humanos la verá señalada.");
    expect(doneMessage(marks, "field")).toBe("Listo: se registró su entrada a las 09:00.");
    expect(doneMessage([], null)).toBe("Listo.");
  });
});

describe("the mark just taken, as the web says it", () => {
  it.each([
    ["start", "Entrada registrada"],
    ["break_start", "Salida a comer registrada"],
    ["break_end", "Regreso de comer registrado"],
    ["end", "Salida registrada"],
  ] satisfies [NextMark, string][])("%s reads «%s»", (type, title) => {
    expect(doneTitle(type)).toBe(title);
  });

  it.each([
    ["strong", null, "Con QR y ubicación"],
    ["medium", null, "Con QR o ubicación"],
    ["basic", null, "Con su llave"],
    ["strong", "field", "En campo, con su ubicación"],
    ["medium", "field", "En campo, sin ubicación precisa"],
  ] satisfies [Evidence, string | null, string][])("evidence %s with flag %s reads «%s»", (level, flag, how) => {
    expect(markHow(level, flag)).toBe(how);
  });

  it("says nothing for a level the field does not name", () => {
    expect(markHow("basic", "field")).toBeNull();
  });

  it.each([
    [["break_start", "end"], "Siguiente: salir a comer o marcar su salida"],
    [["break_end", "end"], "Siguiente: regresar de comer o terminar su jornada"],
    [["end"], "Siguiente: marcar su salida"],
    [["start"], null],
    [[], null],
  ] satisfies [NextMark[], string | null][])("after it, next %j reads «%s»", (next, line) => {
    expect(nextLine(next)).toBe(line);
  });

  it("after coming back from lunch offers only the exit, not a second lunch", () => {
    expect(nextLine(["break_start", "end"], "break_end")).toBe("Siguiente: marcar su salida");
  });
});
