import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import DetailScreen from "../../../components/expenses/detail-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { cancelExpense, fetchExpenseRequest } from "../../../lib/expenses";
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

describe("Una solicitud de gastos", () => {
  it("shows what was asked, who has it and each expense with its receipt", async () => {
    await renderDetail();

    expect(await screen.findByText("Reembolso de $3,350.00")).toBeTruthy();
    expect(fetchExpenseRequest).toHaveBeenCalledWith("alba", "s-1", "r-1");
    expect(screen.getByText("Con su jefe")).toBeTruthy();
    expect(screen.getByText("Visita a la planta de Monterrey")).toBeTruthy();
    expect(screen.getByText("Planta norte")).toBeTruthy();
    expect(screen.getByText("28 al 29 de octubre de 2026")).toBeTruthy();
    expect(screen.getByText("La tiene Beto Ruiz. Si no responde en 3 días hábiles, pasa a quien sigue.")).toBeTruthy();
    expect(screen.getByText("Hospedaje · $3,000.00")).toBeTruthy();
    expect(screen.getByText("28 de octubre de 2026 · Factura (XML y PDF) · Hotel del Norte")).toBeTruthy();
    expect(screen.getByText("Dos noches")).toBeTruthy();
    expect(screen.getByText("Pasa de su política: No había otro hotel cerca")).toBeTruthy();
    expect(screen.getByText("Alimentos · $350.00")).toBeTruthy();
    expect(screen.getByText("29 de octubre de 2026 · Foto")).toBeTruthy();
  });

  it("says when it was just sent", async () => {
    mockParams = { id: "r-1", sent: "1" };
    await renderDetail();

    expect(await screen.findByText("Solicitud enviada. Le avisamos cuando le respondan.")).toBeTruthy();
  });

  it("says why a receipt was rejected and that it is replaced on the web portal", async () => {
    const [first, second] = DETAIL.lines;
    if (first === undefined || second === undefined) throw new Error("no lines");
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...DETAIL, lines: [first, { ...second, status: "rejected", rejectionReason: "El ticket no se lee." }] });
    await renderDetail();

    expect(await screen.findByText("Rechazado: El ticket no se lee.")).toBeTruthy();
    expect(screen.getByText("Para reemplazar o quitar un comprobante rechazado, continúe en el portal web de Humetría.")).toBeTruthy();
  });

  it("sends the proof of an advance to the web portal", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...DETAIL, canAddProof: true, canCancel: false, request: { ...DETAIL.request, kind: "advance", kindLabel: "Anticipo", released: "3000.00", proofDueOn: "2026-11-20" } });
    await renderDetail();

    expect(await screen.findByText("Para comprobar este anticipo, continúe en el portal web de Humetría.")).toBeTruthy();
    expect(screen.getByText("Entregado: $3,000.00 · compruébelo a más tardar el 20 de noviembre de 2026")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar solicitud" })).toBeNull();
  });

  it("cancels it after the person confirms, and shows how it stays", async () => {
    await renderDetail();

    await fireEvent.press(await screen.findByRole("button", { name: "Cancelar solicitud" }));
    expect(screen.getByText("¿Cancelar esta solicitud?")).toBeTruthy();
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...DETAIL, canCancel: false, request: { ...DETAIL.request, status: "cancelled", statusLabel: "Cancelada" } });
    await fireEvent.press(screen.getByRole("button", { name: "Sí, cancelar" }));

    expect(cancelExpense).toHaveBeenCalledWith({ slug: "alba", name: "Ximena Chávez", token: "s-1" }, "r-1", expect.any(Function));
    expect(await screen.findByText("Cancelada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar solicitud" })).toBeNull();
  });

  it("keeps it as it was when the person says no", async () => {
    await renderDetail();

    await fireEvent.press(await screen.findByRole("button", { name: "Cancelar solicitud" }));
    await fireEvent.press(screen.getByRole("button", { name: "No" }));

    expect(cancelExpense).not.toHaveBeenCalled();
    expect(screen.queryByText("¿Cancelar esta solicitud?")).toBeNull();
  });

  it("says why it can no longer be cancelled", async () => {
    jest.mocked(cancelExpense).mockResolvedValue({ kind: "refused", reason: "Esta solicitud ya no se puede cancelar." });
    await renderDetail();

    await fireEvent.press(await screen.findByRole("button", { name: "Cancelar solicitud" }));
    await fireEvent.press(screen.getByRole("button", { name: "Sí, cancelar" }));

    expect(await screen.findByText("Esta solicitud ya no se puede cancelar.")).toBeTruthy();
  });

  it("says when the connection failed while cancelling", async () => {
    jest.mocked(cancelExpense).mockRejectedValue(new ApiError("network_error", 0));
    await renderDetail();

    await fireEvent.press(await screen.findByRole("button", { name: "Cancelar solicitud" }));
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
