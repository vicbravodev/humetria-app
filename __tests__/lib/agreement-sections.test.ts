import { agreementSections } from "../../lib/agreement-sections";

describe("agreementSections", () => {
  it("splits the text by paragraph and takes the short sentence that opens each as its heading", () => {
    expect(agreementSections("Cómo se registra. Usted registra su jornada.\n\nQuién lo ve. Solo Recursos Humanos.")).toEqual([
      { heading: "Cómo se registra", text: "Usted registra su jornada." },
      { heading: "Quién lo ve", text: "Solo Recursos Humanos." },
    ]);
  });

  it("keeps a paragraph without a heading whole", () => {
    expect(agreementSections("Acepto registrar mi asistencia con la llave de este teléfono.")).toEqual([
      { heading: null, text: "Acepto registrar mi asistencia con la llave de este teléfono." },
    ]);
  });

  it("does not take a long first sentence for a heading", () => {
    const long = "Al aceptar, usted y su empresa acuerdan este registro de la jornada y de sus pausas. Hará prueba plena.";
    expect(agreementSections(long)).toEqual([{ heading: null, text: long }]);
  });

  it("leaves out empty paragraphs", () => {
    expect(agreementSections("Uno.\n\n\n\n  \n\nDos.")).toEqual([
      { heading: null, text: "Uno." },
      { heading: null, text: "Dos." },
    ]);
  });
});
