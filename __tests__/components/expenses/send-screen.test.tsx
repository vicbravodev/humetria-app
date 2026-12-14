import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import { SendForm } from "../../../components/expenses/send-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { sendReimbursement } from "../../../lib/expense-drafts";
import { NotSentError } from "../../../lib/proof";
import type { Draft, Expenses } from "../../../lib/expenses";
import { EXPENSES } from "../../support/expenses";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("../../../lib/expense-drafts", () => ({
  ...jest.requireActual<typeof import("../../../lib/expense-drafts")>("../../../lib/expense-drafts"),
  sendReimbursement: jest.fn(),
}));

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const HOTEL: Draft = { id: "d-hotel", category: "Hospedaje", categoryId: "c-hotel", amount: "3000.00", spentOn: "2026-10-30", description: null, exceedsPolicy: true, overrunReason: "Fuimos cinco personas.", receipt: "xml", invoice: { issuer: "HOTEL", total: "3000.00" } };
const FOOD: Draft = { id: "d-food", category: "Alimentos", categoryId: "c-food", amount: "350.00", spentOn: "2026-11-02", description: null, exceedsPolicy: true, overrunReason: null, receipt: "photo", invoice: null };
const TOLL: Draft = { id: "d-toll", category: "Casetas", categoryId: "c-toll", amount: "120.00", spentOn: "2026-11-01", description: null, exceedsPolicy: false, overrunReason: null, receipt: null, invoice: null };
const DATA: Expenses & { offline: boolean } = { ...EXPENSES, noInvoice: null, offline: false, pending: { data: [HOTEL, FOOD, TOLL], total: "3470.00", missingReceipts: 1 } };

/** A screen reader says each box with its category, amount and day. */
const HOTEL_BOX = "Hospedaje, $3,000.00, 30 oct";
const FOOD_BOX = "Alimentos, $350.00, 2 nov";
const TOLL_BOX = "Casetas, $120.00, 1 nov";

const onSent = jest.fn();
let client = new QueryClient();

async function open(expenses = DATA) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <SendForm session={SESSION} expenses={expenses} onSent={onSent} />
    </QueryClientProvider>,
  );
}

async function ask(reason = "Instalación en Torreón") {
  await fireEvent.changeText(screen.getByLabelText("¿Para qué fueron estos gastos?"), reason);
  await fireEvent.press(screen.getByRole("button", { name: /^Pedir reembolso de/ }));
}

function box(name: string) {
  return screen.getByRole("checkbox", { name });
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: SESSION });
});

describe("Pedir reembolso", () => {
  it("asks what the expenses were for, and says the manager reads it first", async () => {
    await open();

    expect(screen.getByText("Pedir reembolso")).toBeTruthy();
    expect(screen.getByLabelText("¿Para qué fueron estos gastos?")).toBeTruthy();
    expect(screen.getByText("Su jefe lo lee primero.")).toBeTruthy();
    expect(screen.getByText("Gastos que incluye")).toBeTruthy();
  });

  it("takes every expense with its receipt, checked, and a screen reader says each box with its amount and day", async () => {
    await open();

    expect(box(HOTEL_BOX).props.accessibilityState).toMatchObject({ checked: true, disabled: false });
    expect(box(FOOD_BOX).props.accessibilityState).toMatchObject({ checked: true, disabled: false });
    expect(screen.getByRole("button", { name: "Pedir reembolso de $3,350.00" })).toBeTruthy();
  });

  it("leaves one out when its box is unchecked, and the total says so", async () => {
    await open();

    await fireEvent.press(box(FOOD_BOX));

    expect(box(FOOD_BOX).props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByRole("button", { name: "Pedir reembolso de $3,000.00" })).toBeTruthy();
  });

  it("turns off the one without receipt, says why and lets it be added there", async () => {
    await open();

    expect(box(TOLL_BOX).props.accessibilityState).toMatchObject({ checked: false, disabled: true });
    expect(screen.getByText("Falta comprobante. Sin él no entra en este reembolso.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Agregar comprobante a Casetas" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/capture", params: { attach: "d-toll" } });
  });

  it("says by how much one passes the policy and asks why there, with what was said before", async () => {
    await open();

    expect(screen.getByText("Pasa de su política por $500.00")).toBeTruthy();
    expect(screen.getAllByLabelText("¿Por qué se pasó?")[0]?.props.value).toBe("Fuimos cinco personas.");
  });

  it("says it passes the policy without an amount when the phone cannot tell by how much", async () => {
    await open();

    expect(screen.getByText("Pasa de su política")).toBeTruthy();
    expect(screen.getAllByLabelText("¿Por qué se pasó?")).toHaveLength(2);
  });

  it("checks no more than a reimbursement takes", async () => {
    await open({ ...DATA, limits: { ...DATA.limits, maxLines: 1 } });

    expect(box(HOTEL_BOX).props.accessibilityState).toMatchObject({ checked: true });
    expect(box(FOOD_BOX).props.accessibilityState).toMatchObject({ checked: false, disabled: true });
    expect(screen.getByText("Un reembolso lleva hasta 1 gasto.")).toBeTruthy();
  });

  it("asks for a reason of at least 5 letters", async () => {
    await open();

    await fireEvent.changeText(screen.getByLabelText("¿Para qué fueron estos gastos?"), "Ida");
    await fireEvent.press(screen.getByRole("button", { name: "Pedir reembolso de $3,350.00" }));

    expect(screen.getByText("Escriba al menos 5 letras.")).toBeTruthy();
  });

  it("closes with «Cancelar»", async () => {
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));

    expect(router.back).toHaveBeenCalled();
  });

  describe("sending it", () => {
    it("asks for the checked ones, with the reason and why each passed the policy", async () => {
      jest.mocked(sendReimbursement).mockResolvedValue({ kind: "sent", id: "r-9" });
      await open();
      const [, food] = screen.getAllByLabelText("¿Por qué se pasó?");
      if (food === undefined) throw new Error("no field");
      await fireEvent.changeText(food, "Era de noche.");

      await ask();

      await waitFor(() => {
        expect(onSent).toHaveBeenCalledWith(expect.objectContaining({ id: "r-9", amount: "3350.00", count: 2 }));
      });
      expect(sendReimbursement).toHaveBeenCalledWith(SESSION, {
        pendingIds: ["d-hotel", "d-food"],
        reason: "Instalación en Torreón",
        overrunReasons: { "d-hotel": "Fuimos cinco personas.", "d-food": "Era de noche." },
      }, expect.any(Function));
    });

    it("reads the lists again as soon as the server took it, before «Listo»", async () => {
      jest.mocked(sendReimbursement).mockResolvedValue({ kind: "sent", id: "r-9" });
      await open();
      const invalidate = jest.spyOn(client, "invalidateQueries");

      await ask();

      await waitFor(() => {
        expect(onSent).toHaveBeenCalled();
      });
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ["expenses"] });
    });

    it("says what was refused of each expense on its row, all at once", async () => {
      jest.mocked(sendReimbursement).mockResolvedValue({ kind: "refused", fields: {
        "overrun_reasons.d-food": "Diga por qué se pasó de la política.",
        "pending.d-hotel.receipt": "La factura ya se usó en otro gasto.",
        reason: "El motivo es muy corto.",
      } });
      await open();

      await ask();

      expect(await screen.findByText("Diga por qué se pasó de la política.")).toBeTruthy();
      expect(screen.getByText("La factura ya se usó en otro gasto.")).toBeTruthy();
      expect(screen.getByText("El motivo es muy corto.")).toBeTruthy();
      expect(onSent).not.toHaveBeenCalled();
    });

    it("asks why there when the server says one the phone did not flag passed the policy, and keeps asking while it is written", async () => {
      const PARKING: Draft = { id: "d-park", category: "Alimentos", categoryId: "c-food", amount: "200.00", spentOn: "2026-11-01", description: null, exceedsPolicy: false, overrunReason: null, receipt: "photo", invoice: null };
      jest.mocked(sendReimbursement)
        .mockResolvedValueOnce({ kind: "refused", fields: { "pending.d-park.overrun_reason": "Diga por qué se pasó de la política." } })
        .mockResolvedValueOnce({ kind: "sent", id: "r-9" });
      await open({ ...DATA, pending: { data: [PARKING], total: "200.00", missingReceipts: 0 } });
      expect(screen.queryByLabelText("¿Por qué se pasó?")).toBeNull();

      await ask();
      expect(await screen.findByText("Diga por qué se pasó de la política.")).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText("¿Por qué se pasó?"), "E");
      expect(screen.queryByText("Diga por qué se pasó de la política.")).toBeNull();
      await fireEvent.changeText(screen.getByLabelText("¿Por qué se pasó?"), "Era fin de semana.");
      await fireEvent.press(screen.getByRole("button", { name: /^Pedir reembolso de/ }));

      await waitFor(() => {
        expect(onSent).toHaveBeenCalled();
      });
      expect(jest.mocked(sendReimbursement).mock.calls[1]?.[1]).toEqual({ pendingIds: ["d-park"], reason: "Instalación en Torreón", overrunReasons: { "d-park": "Era fin de semana." } });
    });

    it("reads the list again when an expense is no longer there", async () => {
      jest.mocked(sendReimbursement).mockResolvedValue({ kind: "gone" });
      await open();
      const invalidate = jest.spyOn(client, "invalidateQueries");

      await ask();

      expect(await screen.findByText("Uno de estos gastos ya no está en «Por enviar». Revise la lista y vuelva a pedirlo.")).toBeTruthy();
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ["expenses"] });
    });

    it("says it may have gone when the network failed, and «Revisar» goes back to the list", async () => {
      jest.mocked(sendReimbursement).mockRejectedValue(new ApiError("network_error", 0));
      await open();
      const invalidate = jest.spyOn(client, "invalidateQueries");

      await ask();

      expect(await screen.findByText("Puede que ya se haya enviado. Revise «Enviados» antes de pedirlo otra vez.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Revisar" }));
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ["expenses"] });
      expect(router.back).toHaveBeenCalled();
    });

    it("says it did not go and can be asked again when the signal failed before the request, while confirming it is the person", async () => {
      jest.mocked(sendReimbursement).mockRejectedValue(new NotSentError());
      await open();

      await ask();

      expect(await screen.findByText("No se envió: no hubo señal. Revise su conexión e intente de nuevo.")).toBeTruthy();
      expect(screen.queryByText(/Puede que ya se haya enviado/)).toBeNull();
      expect(screen.queryByRole("button", { name: "Revisar" })).toBeNull();
      expect(screen.getByRole("button", { name: "Pedir reembolso de $3,350.00" }).props.accessibilityState).toMatchObject({ disabled: false });
    });

    it("stays quiet when the face is cancelled", async () => {
      jest.mocked(sendReimbursement).mockRejectedValue(new ApiError("cancelled", 0));
      await open();

      await ask();

      await waitFor(() => {
        expect(sendReimbursement).toHaveBeenCalled();
      });
      expect(screen.queryByText(/Puede que ya se haya enviado/)).toBeNull();
      expect(screen.getByRole("button", { name: "Pedir reembolso de $3,350.00" }).props.accessibilityState).toMatchObject({ disabled: false });
    });
  });
});
