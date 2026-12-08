import { markLine, queueCount, refusedText, unsavedOnServer } from "../../../lib/offline/words";

describe("the words of the marks without a connection", () => {
  it("counts the marks that wait", () => {
    expect(queueCount(1)).toBe("1 marca sin enviar");
    expect(queueCount(3)).toBe("3 marcas sin enviar");
  });

  it("names the mark and the phone's hour in the person's zone", () => {
    expect(markLine("start", Date.UTC(2026, 11, 8, 15, 2), "America/Mexico_City")).toBe("Entrada · 9:02");
  });

  it("says why the server did not accept a mark, and what to do", () => {
    expect(refusedText("ticket_expired")).toBe("No aceptada: la app llevaba más de 35 días sin internet. Puede pedir una corrección.");
    expect(refusedText("something_new")).toBe("No aceptada: Recursos Humanos la revisará. Puede pedir una corrección.");
    expect(refusedText(null)).toBe("No aceptada: Recursos Humanos la revisará. Puede pedir una corrección.");
  });

  it("knows when RH has no record of a refused mark", () => {
    expect(unsavedOnServer("signature_invalid")).toBe(true);
    expect(unsavedOnServer("wrong_center")).toBe(false);
    expect(unsavedOnServer(null)).toBe(false);
  });
});
