import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import DetailScreen from "../../../components/expenses/detail-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { removeLine } from "../../../lib/expense-advances";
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

jest.mock("../../../lib/expense-advances", () => ({
  ...jest.requireActual<typeof import("../../../lib/expense-advances")>("../../../lib/expense-advances"),
  removeLine: jest.fn(),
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

/** An advance: it has a page of its own (advance-screen). */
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

  // Staging test of Dec 13: accounting accepted less than asked and the app still showed what was asked.
  describe("when accounting accepted less than asked", () => {
    const PARTIAL: ExpenseDetail = withLines(([first, second]) => [
      ...(first === undefined ? [] : [{ ...first, status: "accepted", accepted: "2500.00" }]),
      ...(second === undefined ? [] : [{ ...second, status: "accepted", accepted: "300.00" }]),
    ]);

    it("shows what was accepted, says the rest is the person's, and keeps why it passed the policy after it", async () => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue(PARTIAL);
      await renderDetail();

      expect(await screen.findByText("$2,500.00")).toBeTruthy();
      expect(screen.getByLabelText("Pidió $3,000.00")).toBeTruthy();
      expect(screen.getByText("Se aceptaron $2,500.00 de $3,000.00. La diferencia la cubre usted.\nPasa de su política: No había otro hotel cerca")).toBeTruthy();
      expect(screen.getByText("$300.00")).toBeTruthy();
      expect(screen.getByText("Se aceptaron $300.00 de $350.00. La diferencia la cubre usted.")).toBeTruthy();
    });

    it("marks each one «Aceptado en parte» and says on top what will be paid, and what was asked", async () => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue(PARTIAL);
      await renderDetail();

      expect(await screen.findByText("Le pagarán")).toBeTruthy();
      expect(screen.getByText("$2,800.00")).toBeTruthy();
      expect(screen.queryByText("$3,350.00")).toBeNull();
      expect(screen.getByText("Pidió $3,350.00 · 2 gastos del 28 y 29 oct · enviado el 2 nov")).toBeTruthy();
      expect(screen.getAllByText("Aceptado en parte")).toHaveLength(2);
    });

    it("says it was paid, once it was", async () => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...PARTIAL, request: { ...PARTIAL.request, status: "settled", statusLabel: "Pagado" } });
      await renderDetail();

      expect(await screen.findByText("Le pagaron")).toBeTruthy();
      expect(screen.getByText("$2,800.00")).toBeTruthy();
    });

    it("says nothing more when all of it was accepted", async () => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue(withLines((lines) => lines.map((line) => ({ ...line, status: "accepted", accepted: line.amount }))));
      await renderDetail();

      expect(await screen.findByText("$3,000.00")).toBeTruthy();
      expect(screen.queryByText(/Se aceptaron/)).toBeNull();
      expect(screen.getAllByText("Aceptado")).toHaveLength(2);
      expect(screen.getByText("Le pagarán")).toBeTruthy();
      expect(screen.queryByText(/^Pidió/)).toBeNull();
    });

    it("shows what was asked while it is in review", async () => {
      await renderDetail();

      expect(await screen.findByText("$3,000.00")).toBeTruthy();
      expect(screen.queryByText(/Se aceptaron/)).toBeNull();
      expect(screen.queryByText("Le pagarán")).toBeNull();
      expect(screen.getByText("$3,350.00")).toBeTruthy();
      expect(screen.queryByText("Aceptado")).toBeNull();
    });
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

  describe("with a receipt rejected while accounting reviews it", () => {
    const REJECTED: ExpenseDetail = {
      ...withLines(([first, second]) => [
        ...(first === undefined ? [] : [first]),
        ...(second === undefined ? [] : [{ ...second, status: "rejected", rejectionReason: "El ticket no se lee." }]),
      ]),
      request: { ...DETAIL.request, status: "in_review", statusLabel: "En revisión" },
    };

    beforeEach(() => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue(REJECTED);
    });

    it("changes the receipt of the rejected one only, through the camera", async () => {
      await renderDetail();

      expect(await screen.findByText("El ticket no se lee.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Cambiar el comprobante de Alimentos" }));

      expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/capture", params: { attach: "l-2", request: "r-1" } });
      expect(screen.queryByRole("button", { name: /Hospedaje/ })).toBeNull();
    });

    it("takes the rejected one off after a red question and the face, and reads it again", async () => {
      jest.mocked(removeLine).mockResolvedValue({ kind: "removed" });
      await renderDetail();

      await fireEvent.press(await screen.findByRole("button", { name: "Quitar Alimentos" }));
      expect(screen.getByText("¿Quitar Alimentos de $350.00?")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Sí, quitar" }));

      await waitFor(() => {
        expect(fetchExpenseRequest).toHaveBeenCalledTimes(2);
      });
      expect(removeLine).toHaveBeenCalledWith({ slug: "alba", name: "Ximena Chávez", token: "s-1" }, "r-1", "l-2", expect.any(Function));
    });

    it("says what the server answers when it cannot go", async () => {
      jest.mocked(removeLine).mockResolvedValue({ kind: "refused", fields: { request: "Es el único gasto. Si ya no aplica, cancele la solicitud." } });
      await renderDetail();

      await fireEvent.press(await screen.findByRole("button", { name: "Quitar Alimentos" }));
      await fireEvent.press(screen.getByRole("button", { name: "Sí, quitar" }));

      expect(await screen.findByText("Es el único gasto. Si ya no aplica, cancele la solicitud.")).toBeTruthy();
    });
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
  it("opens the advance's own page, never the v1 one", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(ADVANCE);
    await renderDetail();

    expect(await screen.findByText("Anticipo pedido")).toBeTruthy();
    expect(screen.queryByText("Anticipo de $3,350.00")).toBeNull();
    expect(screen.queryByText("Para comprobar este anticipo, continúe en el portal web de Humetría.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancelar solicitud" })).toBeNull();
  });
});
