import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Platform } from "react-native";

import { CaptureSheet } from "../../../components/expenses/capture-sheet";
import { keepExpense, useExpenseQueue } from "../../../hooks/use-expense-queue";
import type { Draft, PickedReceipt } from "../../../lib/expenses";
import { newEntry } from "../../../lib/expenses-offline/entry";
import { ApiError } from "../../../lib/api";
import { readInvoice } from "../../../lib/expense-drafts";
import { confirmLocally } from "../../../lib/proof";
import { DRAFTS, EXPENSES, OPEN_ADVANCE } from "../../support/expenses";

jest.mock("expo-crypto", () => ({ randomUUID: () => "9F1C2B3A-0000-4000-8000-00000000AAAA" }));
jest.mock("../../../lib/proof", () => ({ confirmLocally: jest.fn() }));
jest.mock("../../../lib/expense-drafts", () => ({
  ...jest.requireActual<typeof import("../../../lib/expense-drafts")>("../../../lib/expense-drafts"),
  readInvoice: jest.fn(),
}));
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
  const { phoneDate, TOKYO } = jest.requireActual<typeof import("../../support/phone-date")>("../../support/phone-date");
  return {
    Host: ({ children }: { children: ReactNode }) => children,
    DatePicker: ({ onDateChange }: PickerProps) => (
      <Pressable accessibilityLabel="ios-day" onPress={() => onDateChange?.(phoneDate(TOKYO, Date.UTC(2026, 9, 26, 15)))}>
        <Text>día</Text>
      </Pressable>
    ),
  };
});
jest.mock("@expo/ui/swift-ui/modifiers", () => ({ datePickerStyle: jest.fn(), labelsHidden: jest.fn(), environment: jest.fn() }));
jest.mock("@expo/ui/jetpack-compose", () => {
  const { Pressable } = jest.requireActual<typeof import("react-native")>("react-native");
  const { phoneDate, MEXICO } = jest.requireActual<typeof import("../../support/phone-date")>("../../support/phone-date");
  return {
    Host: ({ children }: { children: ReactNode }) => children,
    DatePickerDialog: ({ onDateSelected }: PickerProps) => (
      <Pressable accessibilityLabel="android-day" onPress={() => onDateSelected?.(phoneDate(MEXICO, Date.UTC(2026, 9, 26)))} />
    ),
  };
});

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const PHOTO: PickedReceipt = { uri: "file:///cache/photo-1.jpg", name: "comprobante.jpg", kind: "photo", size: null, pixels: 1000, mimeType: "image/jpeg" };
const DATA = { ...EXPENSES, offline: false };
const onSaved = jest.fn();
const onClose = jest.fn();
const onAddReceipt = jest.fn();
const onAddPdf = jest.fn();
const XML: PickedReceipt = { uri: "file:///cache/factura.xml", name: "FAC-1.xml", kind: "xml", size: 2048, pixels: null, mimeType: "text/xml" };
const PDF: PickedReceipt = { uri: "file:///cache/factura.pdf", name: "FAC-1.pdf", kind: "pdf", size: 4096, pixels: null, mimeType: "application/pdf" };
const READ = { issuer: "Gasolinera Los Altos", issuedOn: "2026-10-30", total: "1100.00", categoryId: "c-food", forCompany: true };

async function open(receipt: PickedReceipt | null = PHOTO, data = DATA, invoice: PickedReceipt | null = null, advance: string | null = null) {
  await render(<CaptureSheet session={SESSION} company="Alba del Bajío" expenses={data} receipt={receipt} invoice={invoice} receiptNote="Tomada hoy a las 14:32" advance={advance} onAddReceipt={onAddReceipt} onAddPdf={onAddPdf} onClose={onClose} onSaved={onSaved} />);
}

const ADVANCE_TARGET = { kind: "advance", requestId: OPEN_ADVANCE.id, paidWith: null };
const WITH_ADVANCE = { ...DATA, openAdvances: [OPEN_ADVANCE] };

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

  // SwiftUI keeps the hour it was given: the day is the phone's own, read where the phone is (here a phone in Tokyo at 0:00).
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

  // Material gives the day at 0:00 UTC: a phone in México reads it as the evening before.
  it("opens Material's date dialog on Android and says the day it took, not the one before", async () => {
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

  describe("with the invoice's XML", () => {
    it("reads it with signal: who issued it, for whom, the day and the total, and asks how much of it", async () => {
      jest.mocked(readInvoice).mockResolvedValue({ kind: "read", invoice: READ });
      await open(null, DATA, XML);

      expect(await screen.findByText("Leído de su factura")).toBeTruthy();
      expect(readInvoice).toHaveBeenCalledWith(SESSION, XML);
      expect(screen.getByText("Gasolinera Los Altos")).toBeTruthy();
      expect(screen.getByText("Alba del Bajío")).toBeTruthy();
      expect(screen.getByText("30 oct")).toBeTruthy();
      expect(screen.getByText("$1,100.00")).toBeTruthy();
      expect(screen.getByLabelText("¿Cuánto pide?").props.value).toBe("1100.00");
      expect(screen.getByText("Puede pedir menos que el total, no más.")).toBeTruthy();
      expect(screen.getByText("¿De qué fue? · sugerida por la factura")).toBeTruthy();
      expect(screen.getByRole("radio", { name: "Alimentos" }).props.accessibilityState).toMatchObject({ checked: true });
      expect(screen.queryByText("¿Qué día?")).toBeNull();
      expect(screen.getByText("PDF de la factura")).toBeTruthy();
      expect(screen.getByText("Si lo tiene. No es obligatorio.")).toBeTruthy();
    });

    it("adds the invoice's PDF if there is one", async () => {
      jest.mocked(readInvoice).mockResolvedValue({ kind: "read", invoice: READ });
      await open(null, DATA, XML);
      await screen.findByText("Leído de su factura");

      await fireEvent.press(screen.getByRole("button", { name: "Agregar el PDF de la factura" }));

      expect(onAddPdf).toHaveBeenCalled();
    });

    it("asks no more than the invoice's total, and keeps it on the invoice's day with its PDF", async () => {
      jest.mocked(readInvoice).mockResolvedValue({ kind: "read", invoice: READ });
      jest.mocked(keepExpense).mockResolvedValue(newEntry({ id: "x", owner: "k", createdAt: 1, target: { kind: "pending" }, fields: { amount: "900.00", categoryId: "c-food", spentOn: "2026-10-30", description: "", overrunReason: "" }, files: { invoice: null, receipt: null } }));
      await open(PDF, DATA, XML);
      await screen.findByText("Leído de su factura");

      await fireEvent.changeText(screen.getByLabelText("¿Cuánto pide?"), "1200");
      await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));
      expect(screen.getByText("El monto de este gasto pasa del total de la factura.")).toBeTruthy();
      expect(confirmLocally).not.toHaveBeenCalled();

      await fireEvent.changeText(screen.getByLabelText("¿Cuánto pide?"), "900");
      await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));

      await waitFor(() => {
        expect(onSaved).toHaveBeenCalled();
      });
      expect(keepExpense).toHaveBeenCalledWith(SESSION, {
        id: "9f1c2b3a-0000-4000-8000-00000000aaaa",
        target: { kind: "pending" },
        fields: { amount: "900.00", categoryId: "c-food", spentOn: "2026-10-30", description: "", overrunReason: "" },
        invoice: { uri: XML.uri, name: XML.name },
        receipt: { uri: PDF.uri, name: PDF.name, kind: "pdf" },
      });
    });

    it("says what the server refused of the invoice and keeps nothing", async () => {
      jest.mocked(readInvoice).mockResolvedValue({ kind: "refused", fields: { invoice: "Esta factura no es para su empresa." } });
      await open(null, DATA, XML);

      expect(await screen.findByText("Esta factura no es para su empresa.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));
      expect(confirmLocally).not.toHaveBeenCalled();
    });

    it("without signal asks the amount and the day, and lets the server read it when it goes up", async () => {
      await open(null, { ...DATA, offline: true }, XML);

      expect(readInvoice).not.toHaveBeenCalled();
      expect(screen.getByText("Factura XML")).toBeTruthy();
      expect(screen.getByLabelText("¿Cuánto pagó?")).toBeTruthy();
      expect(screen.getByText("¿Qué día?")).toBeTruthy();
      expect(screen.queryByText("Leído de su factura")).toBeNull();
    });

    it("asks the amount and the day when the invoice can't be read for the network", async () => {
      jest.mocked(readInvoice).mockRejectedValue(new ApiError("network_error", 0));
      await open(null, DATA, XML);

      expect(await screen.findByText("¿Qué día?")).toBeTruthy();
      expect(screen.getByLabelText("¿Cuánto pagó?")).toBeTruthy();
    });
  });

  describe("with an advance being proven (P11)", () => {
    beforeEach(() => {
      jest.mocked(keepExpense).mockResolvedValue(newEntry({ id: "x", owner: "k", createdAt: 1, target: { kind: "pending" }, fields: { amount: "250.00", categoryId: "c-food", spentOn: "2026-11-02", description: "", overrunReason: "" }, files: { invoice: null, receipt: null } }));
    });

    async function fill() {
      await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));
      await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "250");
    }

    it("asks whether it is of the advance or to be reimbursed, with the advance marked, and keeps it in the advance", async () => {
      await open(PHOTO, WITH_ADVANCE);

      expect(screen.getByText("¿Es del anticipo o para reembolso?")).toBeTruthy();
      expect(screen.getByRole("radio", { name: "Del anticipo" }).props.accessibilityState).toMatchObject({ checked: true });
      expect(screen.getByRole("radio", { name: "Para reembolso" })).toBeTruthy();
      expect(screen.getByText("Anticipo «Visita a la planta de Monterrey» · le quedan $3,500.00")).toBeTruthy();
      await fill();

      await fireEvent.press(screen.getByRole("button", { name: "Guardar en el anticipo" }));

      await waitFor(() => {
        expect(onSaved).toHaveBeenCalled();
      });
      expect(confirmLocally).toHaveBeenCalledWith("Confirme que es usted para guardar el gasto");
      expect(jest.mocked(keepExpense).mock.calls[0]?.[1].target).toEqual(ADVANCE_TARGET);
    });

    it("keeps it to be reimbursed when the person says so", async () => {
      await open(PHOTO, WITH_ADVANCE);
      await fireEvent.press(screen.getByRole("radio", { name: "Para reembolso" }));
      await fill();

      expect(screen.queryByText(/le quedan/)).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));

      await waitFor(() => {
        expect(keepExpense).toHaveBeenCalled();
      });
      expect(jest.mocked(keepExpense).mock.calls[0]?.[1].target).toEqual({ kind: "pending" });
    });

    it("names two advances by their reason, the first marked", async () => {
      const second = { ...OPEN_ADVANCE, id: "a-2", reason: "Feria industrial en León", left: "1650.00" };
      await open(PHOTO, { ...DATA, openAdvances: [OPEN_ADVANCE, second] });

      expect(screen.getByRole("radio", { name: "Visita a la planta de Monterrey" }).props.accessibilityState).toMatchObject({ checked: true });
      await fireEvent.press(screen.getByRole("radio", { name: "Feria industrial en León" }));

      expect(screen.getByText("Anticipo «Feria industrial en León» · le quedan $1,650.00")).toBeTruthy();
      await fill();
      await fireEvent.press(screen.getByRole("button", { name: "Guardar en el anticipo" }));
      await waitFor(() => {
        expect(keepExpense).toHaveBeenCalled();
      });
      expect(jest.mocked(keepExpense).mock.calls[0]?.[1].target).toEqual({ ...ADVANCE_TARGET, requestId: "a-2" });
    });

    it("does not ask without an advance", async () => {
      await open();

      expect(screen.queryByText("¿Es del anticipo o para reembolso?")).toBeNull();
      expect(screen.getByRole("button", { name: "Guardar gasto" })).toBeTruthy();
    });

    it("offers only the advance when Gastos is off in the center", async () => {
      await open(PHOTO, { ...WITH_ADVANCE, frozen: true, canAsk: false });

      expect(screen.queryByText("¿Es del anticipo o para reembolso?")).toBeNull();
      expect(screen.queryByRole("radio", { name: "Para reembolso" })).toBeNull();
      expect(screen.getByText("Anticipo «Visita a la planta de Monterrey» · le quedan $3,500.00")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Guardar en el anticipo" })).toBeTruthy();
    });

    it("keeps the advance it was opened from without asking", async () => {
      await open(PHOTO, WITH_ADVANCE, null, OPEN_ADVANCE.id);

      expect(screen.queryByText("¿Es del anticipo o para reembolso?")).toBeNull();
      await fill();
      await fireEvent.press(screen.getByRole("button", { name: "Guardar en el anticipo" }));

      await waitFor(() => {
        expect(keepExpense).toHaveBeenCalled();
      });
      expect(jest.mocked(keepExpense).mock.calls[0]?.[1].target).toEqual(ADVANCE_TARGET);
    });

    it("does not count «Por enviar» toward its 50", async () => {
      const [base] = DRAFTS;
      if (base === undefined) throw new Error("no draft");
      const many: Draft[] = Array.from({ length: 50 }, (_, index) => ({ ...base, id: `d-${String(index)}` }));
      await open(PHOTO, { ...WITH_ADVANCE, pending: { ...DATA.pending, data: many } });
      await fill();

      await fireEvent.press(screen.getByRole("button", { name: "Guardar en el anticipo" }));

      await waitFor(() => {
        expect(keepExpense).toHaveBeenCalled();
      });
    });

    it("says why is asked when the proof is sent, held to its category and to one ticket without invoice", async () => {
      await open(PHOTO, { ...WITH_ADVANCE, noInvoice: { perExpense: "500.00", perRequest: null, left: "100.00" } });
      await fill();
      expect(screen.queryByText(/Su política acepta/)).toBeNull();

      await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "600");

      expect(screen.getByText("Su política acepta hasta $500.00 por gasto sin factura. Puede guardarlo: al enviar la comprobación le pedimos el porqué.")).toBeTruthy();
    });

    it("keeps one without receipt in the advance, never saying «Por enviar»", async () => {
      await open(null, WITH_ADVANCE);

      expect(screen.getByText("Agréguelo cuando lo tenga. Para enviar la comprobación, hace falta.")).toBeTruthy();
      expect(screen.getByText("Se guarda en el anticipo con «Falta comprobante». Para enviar la comprobación, hace falta la foto o la factura.")).toBeTruthy();
      expect(screen.queryByText(/Por enviar/)).toBeNull();
      expect(screen.getByRole("button", { name: "Guardar en el anticipo" })).toBeTruthy();
    });
  });
});
