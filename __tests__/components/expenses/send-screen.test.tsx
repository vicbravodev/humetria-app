import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { SendForm } from "../../../components/expenses/send-screen";
import type { Draft, Expenses } from "../../../lib/expenses";
import { EXPENSES } from "../../support/expenses";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const HOTEL: Draft = { id: "d-hotel", category: "Hospedaje", categoryId: "c-hotel", amount: "3000.00", spentOn: "2026-10-30", description: null, exceedsPolicy: true, overrunReason: "Fuimos cinco personas.", receipt: "xml", invoice: { issuer: "HOTEL", total: "3000.00" } };
const FOOD: Draft = { id: "d-food", category: "Alimentos", categoryId: "c-food", amount: "350.00", spentOn: "2026-11-02", description: null, exceedsPolicy: true, overrunReason: null, receipt: "photo", invoice: null };
const TOLL: Draft = { id: "d-toll", category: "Casetas", categoryId: "c-toll", amount: "120.00", spentOn: "2026-11-01", description: null, exceedsPolicy: false, overrunReason: null, receipt: null, invoice: null };
const DATA: Expenses & { offline: boolean } = { ...EXPENSES, noInvoice: null, offline: false, pending: { data: [HOTEL, FOOD, TOLL], total: "3470.00", missingReceipts: 1 } };

async function open(expenses = DATA) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <SendForm session={SESSION} expenses={expenses} company="Alba del Bajío" timezone="America/Mexico_City" />
    </QueryClientProvider>,
  );
}

function box(name: string) {
  return screen.getByRole("checkbox", { name });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("Pedir reembolso", () => {
  it("asks what the expenses were for, and says the manager reads it first", async () => {
    await open();

    expect(screen.getByText("Pedir reembolso")).toBeTruthy();
    expect(screen.getByLabelText("¿Para qué fueron estos gastos?")).toBeTruthy();
    expect(screen.getByText("Su jefe lo lee primero.")).toBeTruthy();
    expect(screen.getByText("Gastos que incluye")).toBeTruthy();
  });

  it("takes every expense with its receipt, checked", async () => {
    await open();

    expect(box("Hospedaje").props.accessibilityState).toMatchObject({ checked: true, disabled: false });
    expect(box("Alimentos").props.accessibilityState).toMatchObject({ checked: true, disabled: false });
    expect(screen.getByRole("button", { name: "Pedir reembolso de $3,350.00" })).toBeTruthy();
  });

  it("leaves one out when its box is unchecked, and the total says so", async () => {
    await open();

    await fireEvent.press(box("Alimentos"));

    expect(box("Alimentos").props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByRole("button", { name: "Pedir reembolso de $3,000.00" })).toBeTruthy();
  });

  it("turns off the one without receipt, says why and lets it be added there", async () => {
    await open();

    expect(box("Casetas").props.accessibilityState).toMatchObject({ checked: false, disabled: true });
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

    expect(box("Hospedaje").props.accessibilityState).toMatchObject({ checked: true });
    expect(box("Alimentos").props.accessibilityState).toMatchObject({ checked: false, disabled: true });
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
});
