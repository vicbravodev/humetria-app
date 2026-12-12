import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import ExpensesScreen from "../../../components/expenses/expenses-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { fetchExpenses } from "../../../lib/expenses";
import { EXPENSES } from "../../support/expenses";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("../../../lib/expenses", () => ({
  ...jest.requireActual<typeof import("../../../lib/expenses")>("../../../lib/expenses"),
  fetchExpenses: jest.fn(),
}));

async function renderExpenses() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <ExpensesScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(fetchExpenses).mockResolvedValue(EXPENSES);
});

describe("Mis gastos", () => {
  it("lists the person's requests with their state, and opens one", async () => {
    await renderExpenses();

    expect(await screen.findByText("Visita a la planta de Monterrey")).toBeTruthy();
    expect(fetchExpenses).toHaveBeenCalledWith("alba", "s-1", 1);
    expect(screen.getByText("Reembolso · $3,350.00 · 28 al 29 de octubre de 2026")).toBeTruthy();
    expect(screen.getByText("En revisión")).toBeTruthy();
    expect(screen.getByText("Anticipo · $1,500.50 · 10 de septiembre de 2026")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Visita a la planta de Monterrey, Reembolso · $3,350.00 · 28 al 29 de octubre de 2026, En revisión" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/[id]", params: { id: "r-1" } });
  });

  it("opens a new reimbursement", async () => {
    await renderExpenses();

    await fireEvent.press(await screen.findByRole("button", { name: "Pedir reembolso" }));

    expect(router.push).toHaveBeenCalledWith("/expenses/new");
  });

  it("says that the rest of Gastos stays on the web portal", async () => {
    await renderExpenses();

    expect(await screen.findByText("Anticipos, su comprobación y los comprobantes rechazados se atienden en el portal web de Humetría.")).toBeTruthy();
  });

  it("says when the person has asked for nothing yet", async () => {
    jest.mocked(fetchExpenses).mockResolvedValue({ ...EXPENSES, requests: { data: [], page: 1, lastPage: 1, total: 0 } });
    await renderExpenses();

    expect(await screen.findByText("Aún no tiene solicitudes de gastos.")).toBeTruthy();
  });

  it("offers no new request where the person's center does not take them, and says so", async () => {
    jest.mocked(fetchExpenses).mockResolvedValue({ ...EXPENSES, canAsk: false });
    await renderExpenses();

    expect(await screen.findByText("Pedir un reembolso nuevo no está disponible en su centro de trabajo. Aquí sigue viendo lo que ya pidió.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pedir reembolso" })).toBeNull();
  });

  it("says that the team's requests are answered on the web portal", async () => {
    jest.mocked(fetchExpenses).mockResolvedValue({ ...EXPENSES, teamPending: 2 });
    await renderExpenses();

    expect(await screen.findByText("2 solicitudes de su equipo esperan su respuesta. Respóndalas en el portal web de Humetría.")).toBeTruthy();
  });

  it("names what waits for the person on the web portal", async () => {
    jest.mocked(fetchExpenses).mockResolvedValue({
      ...EXPENSES,
      attention: [{ id: "r-1", kind: "fix", reason: "Visita a la planta de Monterrey", startsOn: "2026-10-28", endsOn: "2026-10-29", released: null, proven: "3000.00", proofDueOn: null, rejected: 1, owed: null }],
    });
    await renderExpenses();

    expect(await screen.findByText("1 comprobante rechazado en «Visita a la planta de Monterrey»")).toBeTruthy();
    expect(screen.getByText("Continúe en el portal web de Humetría.")).toBeTruthy();
  });

  it("goes through the pages", async () => {
    jest.mocked(fetchExpenses).mockResolvedValue({ ...EXPENSES, requests: { ...EXPENSES.requests, lastPage: 2, total: 12 } });
    await renderExpenses();

    await fireEvent.press(await screen.findByRole("button", { name: "Ver más antiguas" }));

    expect(fetchExpenses).toHaveBeenLastCalledWith("alba", "s-1", 2);
  });

  it("says Gastos is no longer available when the company turned it off", async () => {
    jest.mocked(fetchExpenses).mockRejectedValue(new ApiError("not_found", 404));
    await renderExpenses();

    expect(await screen.findByText("Gastos ya no está disponible")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Regresar" }));
    expect(router.back).toHaveBeenCalled();
  });
});
