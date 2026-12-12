import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Platform } from "react-native";

import { CaptureSheet } from "../../../components/expenses/capture-sheet";
import { keepExpense, useExpenseQueue } from "../../../hooks/use-expense-queue";
import type { Draft, PickedReceipt } from "../../../lib/expenses";
import { newEntry } from "../../../lib/expenses-offline/entry";
import { confirmLocally } from "../../../lib/proof";
import { DRAFTS, EXPENSES } from "../../support/expenses";

jest.mock("expo-crypto", () => ({ randomUUID: () => "9F1C2B3A-0000-4000-8000-00000000AAAA" }));
jest.mock("../../../lib/proof", () => ({ confirmLocally: jest.fn() }));
jest.mock("../../../hooks/use-expense-queue", () => ({
  ...jest.requireActual<typeof import("../../../hooks/use-expense-queue")>("../../../hooks/use-expense-queue"),
  keepExpense: jest.fn(),
}));
interface PickerProps {
  selection?: Date;
  onDateChange?: (date: Date) => void;
  onDateSelected?: (date: Date) => void;
  onDismissRequest?: () => void;
}
jest.mock("@expo/ui/swift-ui", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Host: ({ children }: { children: ReactNode }) => children,
    DatePicker: ({ onDateChange }: PickerProps) => (
      <Pressable accessibilityLabel="ios-day" onPress={() => onDateChange?.(new Date(2026, 9, 27, 12))}>
        <Text>día</Text>
      </Pressable>
    ),
  };
});
jest.mock("@expo/ui/swift-ui/modifiers", () => ({ datePickerStyle: jest.fn(), labelsHidden: jest.fn(), environment: jest.fn() }));
jest.mock("@expo/ui/jetpack-compose", () => {
  const { Pressable } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Host: ({ children }: { children: ReactNode }) => children,
    DatePickerDialog: ({ onDateSelected }: PickerProps) => (
      <Pressable accessibilityLabel="android-day" onPress={() => onDateSelected?.(new Date(2026, 9, 26, 12))} />
    ),
  };
});

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const PHOTO: PickedReceipt = { uri: "file:///cache/photo-1.jpg", name: "comprobante.jpg", kind: "photo", size: null, pixels: 1000, mimeType: "image/jpeg" };
const DATA = { ...EXPENSES, offline: false };
const onSaved = jest.fn();
const onClose = jest.fn();
const onAddReceipt = jest.fn();

async function open(receipt: PickedReceipt | null = PHOTO, data = DATA) {
  await render(<CaptureSheet session={SESSION} expenses={data} receipt={receipt} invoice={null} receiptNote="Tomada hoy a las 14:32" onAddReceipt={onAddReceipt} onClose={onClose} onSaved={onSaved} />);
}

const originalOS = Platform.OS;
beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = "ios";
  useExpenseQueue.setState({ entries: [] });
  jest.mocked(confirmLocally).mockResolvedValue(true);
});
afterEach(() => {
  Platform.OS = originalOS;
});

describe("CaptureSheet", () => {
  it("asks three things: how much, what for and what day, under the photo of the ticket", async () => {
    await open();

    expect(screen.getByText("Foto del ticket")).toBeTruthy();
    expect(screen.getByText("Tomada hoy a las 14:32")).toBeTruthy();
    expect(screen.getByLabelText("¿Cuánto pagó?")).toBeTruthy();
    expect(screen.getByText("¿De qué fue?")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Hospedaje" })).toBeTruthy();
    expect(screen.getByText("¿Qué día?")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Hoy" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole("radio", { name: "Ayer" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Otro día" })).toBeTruthy();
  });

  it("says the ticket's cap when a photo without invoice passes it", async () => {
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "600");

    expect(screen.getByText("Su política acepta hasta $500.00 por gasto sin factura. Puede guardarlo: al pedir el reembolso le pedimos el porqué.")).toBeTruthy();
  });

  it("says the policy's cap as soon as the amount passes it, and that it can still be kept", async () => {
    await open(PHOTO, { ...DATA, noInvoice: null });
    await fireEvent.press(screen.getByRole("radio", { name: "Hospedaje" }));
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "2400");
    expect(screen.queryByText(/Su política acepta/)).toBeNull();

    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "3000");

    expect(screen.getByText("Su política acepta hasta $2,500.00 por gasto de Hospedaje. Puede guardarlo: al pedir el reembolso le pedimos el porqué.")).toBeTruthy();
  });

  it("keeps it on the phone after the face, with the sheet's id, and closes", async () => {
    jest.mocked(keepExpense).mockResolvedValue(newEntry({ id: "x", owner: "k", createdAt: 1, target: { kind: "pending" }, fields: { amount: "350.00", categoryId: "c-food", spentOn: "2026-11-01", description: "", overrunReason: "" }, files: { invoice: null, receipt: null } }));
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "350");
    await fireEvent.press(screen.getByRole("radio", { name: "Ayer" }));

    await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(confirmLocally).toHaveBeenCalledTimes(1);
    expect(confirmLocally).toHaveBeenCalledWith("Confirme que es usted para guardar el gasto");
    expect(keepExpense).toHaveBeenCalledWith(SESSION, {
      id: "9f1c2b3a-0000-4000-8000-00000000aaaa",
      target: { kind: "pending" },
      fields: { amount: "350.00", categoryId: "c-food", spentOn: "2026-11-01", description: "", overrunReason: "" },
      invoice: null,
      receipt: { uri: PHOTO.uri, name: PHOTO.name, kind: "photo" },
    });
  });

  it("writes nothing when the face is cancelled, and the sheet stays", async () => {
    jest.mocked(confirmLocally).mockResolvedValue(false);
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "350");

    await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));

    await waitFor(() => {
      expect(confirmLocally).toHaveBeenCalled();
    });
    expect(keepExpense).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("says what is missing before asking for the face", async () => {
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));

    expect(screen.getByText("Escriba un monto mayor a cero, en pesos, como 1500.50.")).toBeTruthy();
    expect(screen.getByText("Elija la categoría de este gasto.")).toBeTruthy();
    expect(confirmLocally).not.toHaveBeenCalled();
  });

  it("keeps one without receipt, saying it waits in «Por enviar» and does not go in a reimbursement", async () => {
    await open(null);

    expect(screen.getByText("Sin comprobante")).toBeTruthy();
    expect(screen.getByText("Agréguelo cuando lo tenga. Para pedir el reembolso, hace falta.")).toBeTruthy();
    expect(screen.getByText("Se guarda en «Por enviar» con «Falta comprobante». No entra en un reembolso hasta que le agregue la foto o la factura.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Agregar el comprobante" }));
    expect(onAddReceipt).toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "450");
    await fireEvent.press(screen.getByRole("button", { name: "Guardar sin comprobante" }));

    await waitFor(() => {
      expect(keepExpense).toHaveBeenCalledWith(SESSION, expect.objectContaining({ receipt: null, invoice: null }));
    });
  });

  it("takes another day from the phone's date picker, never after today", async () => {
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "350");
    await fireEvent.press(screen.getByRole("radio", { name: "Otro día" }));
    await fireEvent.press(screen.getByLabelText("ios-day"));

    await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));

    await waitFor(() => {
      expect(keepExpense).toHaveBeenCalled();
    });
    expect(jest.mocked(keepExpense).mock.calls[0]?.[1].fields.spentOn).toBe("2026-10-27");
  });

  it("opens Material's date dialog on Android and says the day it took", async () => {
    Platform.OS = "android";
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Otro día" }));

    await fireEvent.press(screen.getByLabelText("android-day"));

    expect(screen.getByRole("radio", { name: "26 oct" })).toBeTruthy();
  });

  it("keeps no more than 50 waiting to be asked: the server's and the phone's together", async () => {
    const [base] = DRAFTS;
    if (base === undefined) throw new Error("no draft");
    const many: Draft[] = Array.from({ length: 49 }, (_, index) => ({ ...base, id: `d-${String(index)}` }));
    useExpenseQueue.setState({
      entries: [newEntry({ id: "q-1", owner: "k", createdAt: 1, target: { kind: "pending" }, fields: { amount: "1.00", categoryId: null, spentOn: "2026-11-01", description: "", overrunReason: "" }, files: { invoice: null, receipt: null } })],
    });
    await open(PHOTO, { ...DATA, pending: { ...DATA.pending, data: many } });
    await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "350");

    await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));

    expect(screen.getByText("Ya tiene 50 gastos por enviar. Pida el reembolso de algunos o borre los que ya no apliquen.")).toBeTruthy();
    expect(confirmLocally).not.toHaveBeenCalled();
  });

  it("closes with «Cancelar» and keeps nothing", async () => {
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));

    expect(onClose).toHaveBeenCalled();
    expect(keepExpense).not.toHaveBeenCalled();
  });
});
