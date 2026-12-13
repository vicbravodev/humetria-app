import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { authenticateAsync } from "expo-local-authentication";
import type { ReactNode } from "react";

import { CaptureSheet } from "../../../components/expenses/capture-sheet";
import { keepExpense, sendToPending, useExpenseQueue } from "../../../hooks/use-expense-queue";
import { readInvoice } from "../../../lib/expense-drafts";
import type { PickedReceipt } from "../../../lib/expenses";
import { keptAs, newEntry, type QueuedExpense } from "../../../lib/expenses-offline/entry";
import { EXPENSES, OPEN_ADVANCE } from "../../support/expenses";

jest.mock("expo-crypto", () => ({ randomUUID: () => "9F1C2B3A-0000-4000-8000-00000000AAAA" }));
jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));
jest.mock("../../../lib/expense-drafts", () => ({
  ...jest.requireActual<typeof import("../../../lib/expense-drafts")>("../../../lib/expense-drafts"),
  readInvoice: jest.fn(),
}));
jest.mock("../../../hooks/use-expense-queue", () => ({
  ...jest.requireActual<typeof import("../../../hooks/use-expense-queue")>("../../../hooks/use-expense-queue"),
  keepExpense: jest.fn(),
  sendToPending: jest.fn(),
}));
jest.mock("@expo/ui/swift-ui", () => ({ Host: ({ children }: { children: ReactNode }) => children, DatePicker: () => null }));
jest.mock("@expo/ui/swift-ui/modifiers", () => ({ datePickerStyle: jest.fn(), labelsHidden: jest.fn(), environment: jest.fn() }));
jest.mock("@expo/ui/jetpack-compose", () => ({ Host: () => null, DatePickerDialog: () => null }));

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const DATA = { ...EXPENSES, offline: false };
const FIELDS = { amount: "120.00", categoryId: "c-food", spentOn: "2026-11-01", description: "Al aeropuerto", overrunReason: "Era de noche" };
const PHOTO_FILE: { path: string; name: string; kind: "photo" } = { path: "file:///docs/humetria-expenses/alba/e-1/receipt-comprobante.jpg", name: "comprobante.jpg", kind: "photo" };
const PHOTO: PickedReceipt = { uri: PHOTO_FILE.path, name: PHOTO_FILE.name, kind: "photo", size: null, pixels: null, mimeType: null };
const KEPT = keptAs(newEntry({ id: "e-1", owner: "k", createdAt: 1, target: { kind: "pending" }, fields: FIELDS, files: { invoice: null, receipt: PHOTO_FILE } }), "Esa categoría ya no está disponible. Elija otra.");
const onSaved = jest.fn();

async function open(editing: QueuedExpense = KEPT, receipt: PickedReceipt | null = PHOTO, invoice: PickedReceipt | null = null, data = DATA) {
  await render(<CaptureSheet session={SESSION} company="Alba del Bajío" expenses={data} receipt={receipt} invoice={invoice} receiptNote={null} editing={editing} onAddReceipt={jest.fn()} onAddPdf={jest.fn()} onClose={jest.fn()} onSaved={onSaved} />);
}

beforeEach(() => {
  jest.clearAllMocks();
  useExpenseQueue.setState({ entries: [] });
  jest.mocked(authenticateAsync).mockResolvedValue({ success: true });
  jest.mocked(keepExpense).mockResolvedValue(KEPT);
  jest.mocked(sendToPending).mockResolvedValue();
});

describe("Un gasto que no se pudo subir", () => {
  it("says why it did not go up, with what it has", async () => {
    await open();

    expect(screen.getByText("Un gasto")).toBeTruthy();
    expect(screen.getByText(/Esa categoría ya no está disponible\. Elija otra\./)).toBeTruthy();
    expect(screen.getByLabelText("¿Cuánto pagó?").props.value).toBe("120.00");
    expect(screen.getByRole("radio", { name: "Alimentos" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole("radio", { name: "Ayer" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText("Foto del ticket")).toBeTruthy();
  });

  it("keeps it again under the same id after the face, with its files, words and place, without asking where", async () => {
    await open(KEPT, PHOTO, null, { ...DATA, openAdvances: [OPEN_ADVANCE] });
    expect(screen.queryByText("¿Es del anticipo o para reembolso?")).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: "Hospedaje" }));

    await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(authenticateAsync).toHaveBeenCalledWith({ promptMessage: "Confirme que es usted para corregir el gasto" });
    expect(keepExpense).toHaveBeenCalledWith(SESSION, {
      id: "e-1",
      target: { kind: "pending" },
      fields: { ...FIELDS, categoryId: "c-hotel" },
      invoice: null,
      receipt: { uri: PHOTO_FILE.path, name: "comprobante.jpg", kind: "photo" },
    });
  });

  it("keeps one of an advance in its advance, as it was paid", async () => {
    const ofAdvance = keptAs(newEntry({ id: "e-2", owner: "k", createdAt: 1, target: { kind: "advance", requestId: OPEN_ADVANCE.id, paidWith: "company_card" }, fields: FIELDS, files: { invoice: null, receipt: PHOTO_FILE } }), "No se pudo subir este gasto.");
    await open(ofAdvance, PHOTO, null, { ...DATA, openAdvances: [OPEN_ADVANCE] });

    await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(keepExpense).toHaveBeenCalledWith(SESSION, expect.objectContaining({ id: "e-2", target: { kind: "advance", requestId: OPEN_ADVANCE.id, paidWith: "company_card" } }));
    });
  });

  it("is not held to the limit of «Por enviar»: it is counted already", async () => {
    useExpenseQueue.setState({ entries: [KEPT] });
    await open(KEPT, PHOTO, null, { ...DATA, limits: { ...DATA.limits, maxPending: 3 } });

    await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(keepExpense).toHaveBeenCalled();
    });
  });

  it("keeps nothing when the face is cancelled", async () => {
    jest.mocked(authenticateAsync).mockResolvedValue({ success: false, error: "user_cancel" });
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(authenticateAsync).toHaveBeenCalled();
    });
    expect(keepExpense).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("does not take the invoice's total over the amount it had", async () => {
    const XML_FILE = { path: "file:///docs/humetria-expenses/alba/e-3/invoice-FAC-1.xml", name: "FAC-1.xml" };
    const XML: PickedReceipt = { uri: XML_FILE.path, name: XML_FILE.name, kind: "xml", size: null, pixels: null, mimeType: null };
    jest.mocked(readInvoice).mockResolvedValue({ kind: "read", invoice: { issuer: "Gasolinera Los Altos", issuedOn: "2026-10-30", total: "1100.00", categoryId: "c-hotel", forCompany: true } });
    const withInvoice = keptAs(newEntry({ id: "e-3", owner: "k", createdAt: 1, target: { kind: "pending" }, fields: { ...FIELDS, amount: "900.00" }, files: { invoice: XML_FILE, receipt: null } }), "No se pudo subir este gasto.");
    await open(withInvoice, null, XML);

    expect(await screen.findByText("Gasolinera Los Altos")).toBeTruthy();
    expect(screen.getByLabelText("¿Cuánto pide?").props.value).toBe("900.00");
    expect(screen.getByRole("radio", { name: "Alimentos" }).props.accessibilityState).toMatchObject({ checked: true });
  });

  describe("«Mandarlo a Por enviar»", () => {
    const CLOSED = keptAs(newEntry({ id: "e-4", owner: "k", createdAt: 1, target: { kind: "advance", requestId: OPEN_ADVANCE.id, paidWith: null }, fields: FIELDS, files: { invoice: null, receipt: PHOTO_FILE } }), "Este anticipo ya no admite gastos: ya se envió a revisión.", "closed");

    it("sends one whose advance no longer takes expenses to «Por enviar», and closes", async () => {
      await open(CLOSED);

      await fireEvent.press(screen.getByRole("button", { name: "Mandarlo a Por enviar" }));

      await waitFor(() => {
        expect(onSaved).toHaveBeenCalled();
      });
      expect(sendToPending).toHaveBeenCalledWith(SESSION, "e-4");
    });

    it("is offered only when its advance no longer takes it", async () => {
      await open();

      expect(screen.queryByRole("button", { name: "Mandarlo a Por enviar" })).toBeNull();
    });
  });
});
