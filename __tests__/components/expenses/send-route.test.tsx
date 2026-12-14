import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import SendScreen from "../../../components/expenses/send-screen";
import { useSession } from "../../../hooks/use-session";
import { sendReimbursement } from "../../../lib/expense-drafts";
import { fetchExpenseRequest } from "../../../lib/expenses";
import { DETAIL, EXPENSES } from "../../support/expenses";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
const mockState: { expenses: unknown; home: unknown } = { expenses: undefined, home: undefined };
jest.mock("../../../hooks/use-expenses", () => ({ useExpenses: () => ({ data: mockState.expenses, error: null, refetch: () => undefined }) }));
jest.mock("../../../hooks/use-home", () => ({ useHome: () => ({ data: mockState.home }) }));
jest.mock("../../../lib/expense-drafts", () => ({
  ...jest.requireActual<typeof import("../../../lib/expense-drafts")>("../../../lib/expense-drafts"),
  sendReimbursement: jest.fn(),
}));
jest.mock("../../../lib/expenses", () => ({
  ...jest.requireActual<typeof import("../../../lib/expenses")>("../../../lib/expenses"),
  fetchExpenseRequest: jest.fn(),
}));

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const client = new QueryClient();

async function sendOne() {
  await render(
    <QueryClientProvider client={client}>
      <SendScreen />
    </QueryClientProvider>,
  );
  await fireEvent.changeText(screen.getByLabelText("¿Para qué fueron estos gastos?"), "Visita a Saltillo");
  await fireEvent.press(screen.getByRole("button", { name: "Pedir reembolso de $3,000.00" }));
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: SESSION });
  mockState.expenses = { ...EXPENSES, offline: false };
  mockState.home = { company: { name: "Alba del Bajío" }, day: { timezone: "America/Mexico_City" } };
  jest.mocked(sendReimbursement).mockResolvedValue({ kind: "sent", id: "r-9" });
});

describe("expenses/send", () => {
  it("stamps the reimbursement with the hour, says who reviews it first and goes back with «Listo»", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...DETAIL, request: { ...DETAIL.request, approver: "Jorge Treviño" } });
    const invalidate = jest.spyOn(client, "invalidateQueries");
    await sendOne();

    expect(await screen.findByText("$3,000.00 en 1 gasto. Primero lo revisa su jefe, Jorge Treviño; después, contabilidad.")).toBeTruthy();
    expect(fetchExpenseRequest).toHaveBeenCalledWith("alba", "s-1", "r-9");
    expect(screen.getByText("Reembolso pedido")).toBeTruthy();
    expect(screen.getByText("Le avisamos cuando se lo paguen.")).toBeTruthy();
    expect(screen.getByLabelText(/^Sello: reembolso pedido, \$3,000\.00, a las \d{1,2}:\d{2}$/)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Listo" }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["expenses"] });
    expect(router.back).toHaveBeenCalled();
  });

  it("names no one when who reviews it cannot be read", async () => {
    jest.mocked(fetchExpenseRequest).mockRejectedValue(new Error("network"));
    await sendOne();

    expect(await screen.findByText("$3,000.00 en 1 gasto. Primero lo revisa su jefe; después, contabilidad.")).toBeTruthy();
  });
});
