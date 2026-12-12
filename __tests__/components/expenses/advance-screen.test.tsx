import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";

import DetailScreen from "../../../components/expenses/detail-screen";
import { useSession } from "../../../hooks/use-session";
import { cancelExpense, fetchExpenseRequest } from "../../../lib/expenses";
import { ADVANCE_ASKED } from "../../support/expenses";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => ({ id: "5e1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b" }) }));
jest.mock("../../../lib/expenses", () => ({
  ...jest.requireActual<typeof import("../../../lib/expenses")>("../../../lib/expenses"),
  fetchExpenseRequest: jest.fn(),
  cancelExpense: jest.fn(),
}));

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };

async function renderAdvance() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <DetailScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: SESSION });
  jest.mocked(fetchExpenseRequest).mockResolvedValue(ADVANCE_ASKED);
  jest.mocked(cancelExpense).mockResolvedValue({ kind: "cancelled" });
});

describe("Un anticipo pedido", () => {
  it("shows what was asked, its days, the steps and who has it", async () => {
    await renderAdvance();

    expect(await screen.findByText("Anticipo pedido")).toBeTruthy();
    expect(screen.getByText("Anticipo")).toBeTruthy();
    expect(screen.getByText("$5,000.00")).toBeTruthy();
    expect(screen.getByText("Feria industrial en León")).toBeTruthy();
    expect(screen.getByText("Del 14 al 16 nov · pedido hoy")).toBeTruthy();
    expect(screen.getByLabelText("Su jefe: lo tiene ahora")).toBeTruthy();
    expect(screen.getByLabelText("Contabilidad: falta")).toBeTruthy();
    expect(screen.getByLabelText("Entregado: falta")).toBeTruthy();
    expect(screen.getByText("Lo tiene Jorge Treviño. Después, contabilidad le entrega el dinero y aquí dirá «Entregado».")).toBeTruthy();
  });

  it("lists what it estimated by concept", async () => {
    await renderAdvance();

    expect(await screen.findByText("Lo que pidió")).toBeTruthy();
    expect(screen.getByText("Hospedaje")).toBeTruthy();
    expect(screen.getByText("$3,000.00")).toBeTruthy();
    expect(screen.getByText("Comidas con cliente")).toBeTruthy();
    expect(screen.getByText("$2,000.00")).toBeTruthy();
    expect(screen.getAllByText("Estimado")).toHaveLength(2);
  });

  it("cancels it after the person confirms how much, while no one handed the money", async () => {
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: "Cancelar este anticipo" }));
    expect(screen.getByText("¿Cancelar el anticipo de $5,000.00?")).toBeTruthy();
    expect(screen.getByText("Ya no lo revisará nadie. Si lo necesita después, tendrá que pedirlo de nuevo.")).toBeTruthy();
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...ADVANCE_ASKED, canCancel: false, request: { ...ADVANCE_ASKED.request, status: "cancelled", statusLabel: "Cancelada" } });
    await fireEvent.press(screen.getByRole("button", { name: "Sí, cancelar" }));

    expect(cancelExpense).toHaveBeenCalledWith(SESSION, "5e1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b", expect.any(Function));
    expect(await screen.findByText("Se canceló este anticipo.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar este anticipo" })).toBeNull();
  });

  it("offers no cancel once accounting has it and the server says no, nor after", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...ADVANCE_ASKED, canCancel: false, request: { ...ADVANCE_ASKED.request, status: "awaiting_accounting", statusLabel: "Con contabilidad" } });
    await renderAdvance();

    expect(await screen.findByLabelText("Contabilidad: lo tiene ahora")).toBeTruthy();
    expect(screen.queryByText(/Lo tiene Jorge/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancelar este anticipo" })).toBeNull();
  });

  it("says it was rejected in place of the steps", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...ADVANCE_ASKED, canCancel: false, request: { ...ADVANCE_ASKED.request, status: "rejected", statusLabel: "Rechazada" } });
    await renderAdvance();

    expect(await screen.findByText("Se rechazó este anticipo.")).toBeTruthy();
    expect(screen.queryByLabelText(/^Su jefe/)).toBeNull();
  });
});
