import { doneMessage, refusalMessage } from "../../lib/mark-messages";

describe("mark messages", () => {
  it("says why a mark was refused, in words, with what to do", () => {
    expect(refusalMessage("outside_zone")).toBe(
      "Está fuera de la zona de su centro de trabajo. Acérquese e intente de nuevo. Si no puede, pida a Recursos Humanos una corrección de su marca.",
    );
    expect(refusalMessage("day_not_open")).toBe("Primero marque su entrada.");
    expect(refusalMessage("qr_other_center", "Oficinas")).toBe(
      "Ese código es del centro Oficinas. Escanee el de la pantalla de su centro. Si no puede, pida a Recursos Humanos una corrección de su marca.",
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
