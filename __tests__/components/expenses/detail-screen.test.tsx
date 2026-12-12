import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import DetailScreen from "../../../components/expenses/detail-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { cancelExpense, fetchExpenseRequest } from "../../../lib/expenses";
import type { ExpenseDetail } from "../../../lib/expenses";
import { DETAIL } from "../../support/expenses";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
let mockParams: Record<string, string> = { id: "r-1" };
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => mockParams }));
jest.mock("../../../lib/expenses", () => ({
  ...jest.requireActual<typeof import("../../../lib/expenses")>("../../../lib/expenses"),
  fetchExpenseRequest: jest.fn(),
  cancelExpense: jest.fn(),
}));

async function renderDetail() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <DetailScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { id: "r-1" };
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(fetchExpenseRequest).mockResolvedValue(DETAIL);
  jest.mocked(cancelExpense).mockResolvedValue({ kind: "cancelled" });
});

/** An advance keeps the page it had (v1). */
const ADVANCE: ExpenseDetail = { ...DETAIL, request: { ...DETAIL.request, kind: "advance", kindLabel: "Anticipo" } };

function withLines(change: (lines: ExpenseDetail["lines"]) => ExpenseDetail["lines"]): ExpenseDetail {
  return { ...DETAIL, lines: change(DETAIL.lines) };
}

describe("Un reembolso enviado", () => {
  it("is titled by its reason, with the amount, its days, the steps and who has it", async () => {
    await renderDetail();

    expect(await screen.findByText("Visita a la planta de Monterrey")).toBeTruthy();
    expect(fetchExpenseRequest).toHaveBeenCalledWith("alba", "s-1", "r-1");
    expect(screen.getByText("$3,350.00")).toBeTruthy();
    expect(screen.getByText("2 gastos del 28 y 29 oct · enviado el 2 nov")).toBeTruthy();
    expect(screen.getByLabelText("Su jefe: lo tiene ahora")).toBeTruthy();
    expect(screen.getByLabelText("Contabilidad: falta")).toBeTruthy();
    expect(screen.getByText("Lo tiene Beto Ruiz. Si no responde en 3 días hábiles, pasa a quien sigue.")).toBeTruthy();
    expect(screen.queryByText("Reembolso de $3,350.00")).toBeNull();
  });

  it("draws each expense as in «Por enviar», with what passed the policy in amber", async () => {
    await renderDetail();

    expect(await screen.findByText("Hospedaje")).toBeTruthy();
    expect(screen.getByText("28 oct · Factura XML")).toBeTruthy();
    expect(screen.getByText("$3,000.00")).toBeTruthy();
    expect(screen.getByText("Pasa de su política: No había otro hotel cerca")).toBeTruthy();
    expect(screen.getByText("Alimentos")).toBeTruthy();
    expect(screen.getByText("29 oct · Foto del ticket")).toBeTruthy();
  });

  it("says why an expense was rejected, and offers nothing to change it here", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(withLines(([first, second]) => [
      ...(first === undefined ? [] : [first]),
      ...(second === undefined ? [] : [{ ...second, status: "rejected", rejectionReason: "El ticket no se lee." }]),
    ]));
    await renderDetail();

    expect(await screen.findByText("El ticket no se lee.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Cambiar|Quitar/ })).toBeNull();
  });

  it("trades the steps for a note when it was rejected", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...DETAIL, canCancel: false, request: { ...DETAIL.request, status: "rejected", statusLabel: "Rechazada" } });
    await renderDetail();

    expect(await screen.findByText("Se rechazó este reembolso.")).toBeTruthy();
    expect(screen.queryByLabelText(/^Su jefe/)).toBeNull();
  });

  it("cancels it after the person confirms how much, and shows how it stays", async () => {
    await renderDetail();

    await fireEvent.press(await screen.findByRole("button", { name: "Cancelar este reembolso" }));
    expect(screen.getByText("¿Cancelar el reembolso de $3,350.00?")).toBeTruthy();
    expect(screen.getByText("Ya no lo revisará nadie. Sus gastos no regresan a «Por enviar» y sus facturas quedan libres para usarlas otra vez.")).toBeTruthy();
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...DETAIL, canCancel: false, request: { ...DETAIL.request, status: "cancelled", statusLabel: "Cancelada" } });
    await fireEvent.press(screen.getByRole("button", { name: "Sí, cancelar" }));

    expect(cancelExpense).toHaveBeenCalledWith({ slug: "alba", name: "Ximena Chávez", token: "s-1" }, "r-1", expect.any(Function));
    expect(await screen.findByText("Se canceló este reembolso.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar este reembolso" })).toBeNull();
  });

  it("keeps it as it was when the person says no", async () => {
    await renderDetail();

    await fireEvent.press(await screen.findByRole("button", { name: "Cancelar este reembolso" }));
    await fireEvent.press(screen.getByRole("button", { name: "No" }));

    expect(cancelExpense).not.toHaveBeenCalled();
    expect(screen.queryByText("¿Cancelar el reembolso de $3,350.00?")).toBeNull();
  });

  it("says why it can no longer be cancelled, and when the connection failed", async () => {
    jest.mocked(cancelExpense).mockResolvedValueOnce({ kind: "refused", reason: "Esta solicitud ya no se puede cancelar." }).mockRejectedValueOnce(new ApiError("network_error", 0));
    await renderDetail();

    await fireEvent.press(await screen.findByRole("button", { name: "Cancelar este reembolso" }));
    await fireEvent.press(screen.getByRole("button", { name: "Sí, cancelar" }));
    expect(await screen.findByText("Esta solicitud ya no se puede cancelar.")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar este reembolso" }));
    await fireEvent.press(screen.getByRole("button", { name: "Sí, cancelar" }));
    await waitFor(() => {
      expect(screen.getByText("Revise su conexión e intente de nuevo.")).toBeTruthy();
    });
  });

  it("says when the request is not there", async () => {
    jest.mocked(fetchExpenseRequest).mockRejectedValue(new ApiError("not_found", 404));
    await renderDetail();

    expect(await screen.findByText("No encontramos esta solicitud")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Regresar" }));
    expect(router.back).toHaveBeenCalled();
  });
});

describe("Un anticipo", () => {
  it("keeps what was asked, who has it and each expense with its receipt", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(ADVANCE);
    await renderDetail();

    expect(await screen.findByText("Anticipo de $3,350.00")).toBeTruthy();
    expect(screen.getByText("Con su jefe")).toBeTruthy();
    expect(screen.getByText("Planta norte")).toBeTruthy();
    expect(screen.getByText("La tiene Beto Ruiz. Si no responde en 3 días hábiles, pasa a quien sigue.")).toBeTruthy();
    expect(screen.getByText("Hospedaje · $3,000.00")).toBeTruthy();
    expect(screen.getByText("28 de octubre de 2026 · Factura (XML y PDF) · Hotel del Norte")).toBeTruthy();
  });

  it("says when it was just sent", async () => {
    mockParams = { id: "r-1", sent: "1" };
    jest.mocked(fetchExpenseRequest).mockResolvedValue(ADVANCE);
    await renderDetail();

    expect(await screen.findByText("Solicitud enviada. Le avisamos cuando le respondan.")).toBeTruthy();
  });

  it("sends its proof to the web portal", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...ADVANCE, canAddProof: true, canCancel: false, request: { ...ADVANCE.request, released: "3000.00", proofDueOn: "2026-11-20" } });
    await renderDetail();

    expect(await screen.findByText("Para comprobar este anticipo, continúe en el portal web de Humetría.")).toBeTruthy();
    expect(screen.getByText("Entregado: $3,000.00 · compruébelo a más tardar el 20 de noviembre de 2026")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar solicitud" })).toBeNull();
  });

  it("cancels it after the person confirms", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(ADVANCE);
    await renderDetail();

    await fireEvent.press(await screen.findByRole("button", { name: "Cancelar solicitud" }));
    expect(screen.getByText("¿Cancelar esta solicitud?")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Sí, cancelar" }));

    expect(cancelExpense).toHaveBeenCalledWith({ slug: "alba", name: "Ximena Chávez", token: "s-1" }, "r-1", expect.any(Function));
  });
});
