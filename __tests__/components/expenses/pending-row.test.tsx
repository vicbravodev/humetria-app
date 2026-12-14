import { fireEvent, render, screen } from "@testing-library/react-native";

import { PendingRow, queuedRow } from "../../../components/expenses/pending-row";
import { newEntry } from "../../../lib/expenses-offline/entry";
import { QUEUE_WORDS } from "../../../lib/expense-words";

const FIELDS = { amount: "120.00", categoryId: "c-food", spentOn: "2026-11-02", description: "", overrunReason: "" };
const CATEGORIES = [{ id: "c-food", name: "Alimentos" }];
const PHOTO: { path: string; name: string; kind: "photo" } = { path: "file:///docs/e-1/receipt-comprobante.jpg", name: "comprobante.jpg", kind: "photo" };

function entry(overrides: Partial<ReturnType<typeof newEntry>> = {}) {
  return { ...newEntry({ id: "E-1", owner: "key-1", createdAt: 1, target: { kind: "pending" }, fields: FIELDS, files: { invoice: null, receipt: PHOTO } }), ...overrides };
}

describe("PendingRow", () => {
  it("says the category, its day and what proves it, and its amount", async () => {
    await render(<PendingRow category="Gasolina" line="Ayer · Factura XML" amount="1100.00" receipt="xml" />);

    expect(screen.getByText("Gasolina")).toBeTruthy();
    expect(screen.getByText("Ayer · Factura XML")).toBeTruthy();
    expect(screen.getByText("$1,100.00")).toBeTruthy();
    expect(screen.getByText("XML")).toBeTruthy();
  });

  it("shows what proves it as a badge: Foto, PDF or XML (D16)", async () => {
    await render(<PendingRow category="Comidas" line="Hoy · Foto del ticket" amount="1250.00" receipt="photo" />);
    expect(screen.getByText("Foto")).toBeTruthy();

    await render(<PendingRow category="Comidas" line="Hoy · PDF" amount="1250.00" receipt="pdf" />);
    expect(screen.getAllByText("PDF").length).toBeGreaterThan(0);
  });

  it("says «Falta comprobante · Agregar» without receipt, and «Agregar» adds it", async () => {
    const onAdd = jest.fn();
    await render(<PendingRow category="Casetas" line="Hoy" amount="450.00" receipt={null} onAdd={onAdd} />);

    expect(screen.getByText(/Falta comprobante/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Agregar comprobante a Casetas" }));

    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("says a note under it, as a line goes past the policy or was rejected", async () => {
    await render(<PendingRow category="Comidas" line="9 dic · Factura XML" amount="1800.00" receipt="xml" note={{ text: "Pasa de su política: fuimos cinco personas.", tone: "warn" }} />);

    expect(screen.getByText("Pasa de su política: fuimos cinco personas.")).toBeTruthy();
  });

  it("under the amount, what accounting decided; struck through, what was asked when less was accepted", async () => {
    await render(<PendingRow category="Alimentos" line="12 dic · Factura XML" amount="1500.00" asked="1600.00" verdict={{ text: "Aceptado en parte", tone: "warn" }} receipt="xml" />);

    expect(screen.getByText("$1,500.00")).toBeTruthy();
    const struck = screen.getByText("$1,600.00");
    expect(struck).toHaveStyle({ textDecorationLine: "line-through" });
    expect(screen.getByLabelText("Pidió $1,600.00")).toBeTruthy();
    expect(screen.getByText("Aceptado en parte")).toBeTruthy();
  });

  it("draws no struck amount and no verdict when it is given none", async () => {
    await render(<PendingRow category="Alimentos" line="12 dic" amount="1500.00" receipt="xml" />);

    expect(screen.queryByText("Aceptado")).toBeNull();
    expect(screen.getAllByText(/\$/)).toHaveLength(1);
  });

  it("says where one on the phone stands: waiting for signal, or going up", async () => {
    await render(<PendingRow category="Estacionamiento" line="Hoy · Foto del ticket" amount="120.00" receipt="photo" phase={{ kind: "queued" }} />);
    expect(screen.getByText(QUEUE_WORDS.queued)).toBeTruthy();

    await render(<PendingRow category="Estacionamiento" line="Hoy · Foto del ticket" amount="120.00" receipt="photo" phase={{ kind: "uploading" }} />);
    expect(screen.getByText(QUEUE_WORDS.uploading)).toBeTruthy();
  });

  it("shows one the server did not take with why, and only «Corregir» and «Quitar» to press", async () => {
    const onAdd = jest.fn();
    await render(<PendingRow category="Alimentos" line="Hoy" amount="120.00" receipt={null} onAdd={onAdd} onCorrect={jest.fn()} onRemove={jest.fn()} phase={{ kind: "kept", reason: "Esa categoría ya no está disponible. Elija otra." }} />);

    expect(screen.getByText(QUEUE_WORDS.kept)).toBeTruthy();
    expect(screen.getByText("Esa categoría ya no está disponible. Elija otra.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Corregir Alimentos" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Quitar Alimentos" })).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(2);
  });

  it("corrects it and takes it off, each by its category", async () => {
    const onCorrect = jest.fn();
    const onRemove = jest.fn();
    await render(<PendingRow category="Hospedaje" line="30 oct · Factura XML" amount="3000.00" receipt="xml" onCorrect={onCorrect} onRemove={onRemove} />);

    expect(screen.getByText("Corregir")).toBeTruthy();
    expect(screen.getByText("Quitar")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Corregir Hospedaje" }));
    expect(onCorrect).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Quitar Hospedaje" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("changes the receipt of one that has it", async () => {
    const onReplace = jest.fn();
    await render(<PendingRow category="Hospedaje" line="30 oct · Factura XML" amount="3000.00" receipt="xml" onReplace={onReplace} />);

    expect(screen.getByText("Cambiar comprobante")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cambiar el comprobante de Hospedaje" }));

    expect(onReplace).toHaveBeenCalledTimes(1);
  });

  it("offers only what it is given", async () => {
    await render(<PendingRow category="Hospedaje" line="30 oct · Factura XML" amount="3000.00" receipt="xml" onRemove={jest.fn()} />);

    expect(screen.queryByRole("button", { name: "Corregir Hospedaje" })).toBeNull();
    expect(screen.getByRole("button", { name: "Quitar Hospedaje" })).toBeTruthy();
  });

  it("offers nothing while it waits for signal or goes up", async () => {
    await render(<PendingRow category="Alimentos" line="Hoy" amount="120.00" receipt="photo" onCorrect={jest.fn()} onRemove={jest.fn()} phase={{ kind: "queued" }} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);

    await render(<PendingRow category="Alimentos" line="Hoy" amount="120.00" receipt="photo" onCorrect={jest.fn()} onRemove={jest.fn()} phase={{ kind: "uploading" }} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});

describe("an expense on the phone, as a row", () => {
  it("reads its category, day, receipt and where it stands", () => {
    expect(queuedRow(entry(), CATEGORIES, new Set(), "2026-11-02")).toEqual({
      key: "e-1", category: "Alimentos", line: "Hoy · Foto del ticket", amount: "120.00", receipt: "photo", phase: { kind: "queued" },
    });
    expect(queuedRow(entry(), CATEGORIES, new Set(["e-1"]), "2026-11-02").phase).toEqual({ kind: "uploading" });
    expect(queuedRow(entry({ state: "kept", reason: "No se pudo subir este gasto." }), CATEGORIES, new Set(), "2026-11-02").phase).toEqual({ kind: "kept", reason: "No se pudo subir este gasto." });
  });

  it("says an invoice as XML, and «Gasto» when its category is not known here", () => {
    const invoice = entry({ fields: { ...FIELDS, categoryId: null }, files: { invoice: { path: "file:///x.xml", name: "f.xml" }, receipt: null } });
    expect(queuedRow(invoice, CATEGORIES, new Set(), "2026-11-03")).toMatchObject({ category: "Gasto", line: "Ayer · Factura XML", receipt: "xml" });
  });
});
