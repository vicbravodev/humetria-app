import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { authenticateAsync } from "expo-local-authentication";
import { router } from "expo-router";
import type { ReactNode } from "react";

import DetailScreen from "../../../components/expenses/detail-screen";
import { discardExpense, useExpenseQueue } from "../../../hooks/use-expense-queue";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { nothingSpent, removeLine, submitProof } from "../../../lib/expense-advances";
import { cancelExpense, fetchExpenseRequest, type ExpenseDetail } from "../../../lib/expenses";
import { keptAs, newEntry } from "../../../lib/expenses-offline/entry";
import { ADVANCE_ASKED, ADVANCE_DETAIL, DETAIL } from "../../support/expenses";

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

jest.mock("../../../lib/expense-advances", () => ({
  ...jest.requireActual<typeof import("../../../lib/expense-advances")>("../../../lib/expense-advances"),
  submitProof: jest.fn(),
  removeLine: jest.fn(),
  nothingSpent: jest.fn(),
}));
jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));
jest.mock("../../../hooks/use-expense-queue", () => ({
  ...jest.requireActual<typeof import("../../../hooks/use-expense-queue")>("../../../hooks/use-expense-queue"),
  discardExpense: jest.fn(),
}));
jest.mock("../../../hooks/use-home", () => ({ useHome: () => ({ data: { company: { name: "Alba del Bajío" }, day: { timezone: "America/Mexico_City" } } }) }));
// The native menu of «…», as plain buttons: its items are what is tested here.
jest.mock("@expo/ui/swift-ui", () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Host: View,
    Image: () => null,
    Menu: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => (
      <Pressable accessibilityRole="menuitem" onPress={onPress}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});

const ID = "5e1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };

let client = new QueryClient();

async function renderAdvance() {
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <DetailScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: SESSION });
  useExpenseQueue.setState({ entries: [], uploading: new Set() });
  jest.mocked(fetchExpenseRequest).mockResolvedValue(ADVANCE_ASKED);
  jest.mocked(cancelExpense).mockResolvedValue({ kind: "cancelled" });
  jest.mocked(submitProof).mockResolvedValue({ kind: "sent", id: ID });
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

/** An expense of this advance kept on the phone, waiting for signal. */
const QUEUED = newEntry({
  id: "q-1", owner: "k", createdAt: 1, target: { kind: "advance", requestId: ID, paidWith: null },
  fields: { amount: "250.00", categoryId: "c-food", spentOn: "2026-11-02", description: "", overrunReason: "" },
  files: { invoice: null, receipt: { path: "expenses/q-1.jpg", name: "comprobante.jpg", kind: "photo" } },
});

const [, FOOD] = ADVANCE_DETAIL.lines;
if (FOOD === undefined) throw new Error("no line");

/** The same advance with an expense still without its receipt. */
const MISSING = {
  ...ADVANCE_DETAIL,
  lines: [...ADVANCE_DETAIL.lines, { ...FOOD, id: "l-3", category: "Casetas", amount: "250.00", spentOn: "2026-11-01", receipts: [] }],
  missingReceipts: 1,
};

describe("Un anticipo entregado", () => {
  beforeEach(() => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(ADVANCE_DETAIL);
  });

  it("shows what was handed, what is proven, what is left and until when", async () => {
    await renderAdvance();

    expect(await screen.findByText("Entregado · Visita a la planta de Monterrey")).toBeTruthy();
    expect(screen.getByText("$5,000.00")).toBeTruthy();
    expect(screen.getByText("Comprobado")).toBeTruthy();
    expect(screen.getByText("$3,350.00")).toBeTruthy();
    expect(screen.getByText("Le quedan por comprobar")).toBeTruthy();
    expect(screen.getByText("$1,650.00")).toBeTruthy();
    expect(screen.getByText("Compruébelo antes del 1 dic.")).toBeTruthy();
    expect(screen.queryByText("Anticipo pedido")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancelar este anticipo" })).toBeNull();
  });

  it("keeps «Entregado» on the card of an advance past its day (the server's «Vencido» is said by the date line)", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...ADVANCE_DETAIL, request: { ...ADVANCE_DETAIL.request, statusLabel: "Vencido", overdue: true } });
    await renderAdvance();

    expect(await screen.findByText("Entregado · Visita a la planta de Monterrey")).toBeTruthy();
  });

  it("lists its expenses with their receipts, the ones still on the phone first", async () => {
    useExpenseQueue.setState({ entries: [QUEUED, { ...QUEUED, id: "q-2", target: { kind: "pending" } }] });
    await renderAdvance();

    expect(await screen.findByText("Gastos del anticipo · 3")).toBeTruthy();
    const rows = screen.getByTestId("advance-lines");
    expect(within(rows).getByText("Hospedaje")).toBeTruthy();
    expect(within(rows).getByText("28 oct · Factura XML")).toBeTruthy();
    expect(within(rows).getByText("29 oct · Foto del ticket")).toBeTruthy();
    expect(within(rows).getAllByText("Alimentos")).toHaveLength(2);
    expect(within(rows).getByText("$250.00")).toBeTruthy();
    expect(within(rows).getByText("Por subir · Se sube solo al volver la señal")).toBeTruthy();
  });

  // Staging test of Dec 13: accounting accepted less than asked and the app still showed what was asked.
  it("shows what accounting accepted of an expense, when it was less than asked", async () => {
    const [hotel, food] = ADVANCE_DETAIL.lines.filter((line) => line.phase === "actual");
    if (hotel === undefined || food === undefined) throw new Error("no lines");
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...ADVANCE_DETAIL, lines: [{ ...hotel, status: "accepted", accepted: "2500.00" }, food] });
    await renderAdvance();

    const rows = await screen.findByTestId("advance-lines");
    expect(within(rows).getByText("$2,500.00")).toBeTruthy();
    expect(within(rows).getByText("Se aceptaron $2,500.00 de $3,000.00. La diferencia la cubre usted.")).toBeTruthy();
    expect(within(rows).getByLabelText("Pidió $3,000.00")).toBeTruthy();
    expect(within(rows).getByText("Aceptado en parte")).toBeTruthy();
  });

  it("says which receipt is missing and adds it to that expense", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(MISSING);
    await renderAdvance();

    expect(await screen.findByText("Falta el comprobante de Casetas.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Agregar comprobante a Casetas" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/capture", params: { attach: "l-3", request: ID } });
  });

  it("adds an expense to this advance, from the camera, Fotos or an invoice", async () => {
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: "Agregar gasto" }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/expenses/capture", params: { advance: ID } });
    await fireEvent.press(screen.getByRole("menuitem", { name: "Elegir de Fotos" }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/expenses/capture", params: { advance: ID, from: "photos" } });
    await fireEvent.press(screen.getByRole("menuitem", { name: "Subir factura XML" }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/expenses/capture", params: { advance: ID, from: "xml" } });
  });

  it("offers nothing to add once it no longer takes expenses", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...MISSING, canAddProof: false, canSubmitProof: false });
    await renderAdvance();

    expect(await screen.findByText("Casetas")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Agregar gasto" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Agregar comprobante a Casetas" })).toBeNull();
  });

  it("changes the receipt of an expense that has it, through the camera, and never corrects its amount here", async () => {
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: "Cambiar el comprobante de Hospedaje" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/capture", params: { attach: "l-1", request: ID } });
    expect(screen.queryByRole("button", { name: "Corregir Hospedaje" })).toBeNull();
  });

  it("takes an expense off after a red question and the face, and reads the advance again", async () => {
    jest.mocked(removeLine).mockResolvedValue({ kind: "removed" });
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: "Quitar Hospedaje" }));
    expect(screen.getByText("¿Quitar Hospedaje de $3,000.00?")).toBeTruthy();
    expect(screen.getByText("Sale de esta solicitud con su comprobante. No se puede deshacer.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Sí, quitar" }));

    await waitFor(() => {
      expect(fetchExpenseRequest).toHaveBeenCalledTimes(2);
    });
    expect(removeLine).toHaveBeenCalledWith(SESSION, ID, "l-1", expect.any(Function));
  });

  it("says why the server did not take it off, and nothing when the face is cancelled", async () => {
    jest.mocked(removeLine).mockRejectedValueOnce(new ApiError("cancelled", 0)).mockResolvedValueOnce({ kind: "refused", fields: { request: "Esta solicitud ya no admite cambios." } });
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: "Quitar Hospedaje" }));
    await fireEvent.press(screen.getByRole("button", { name: "Sí, quitar" }));
    await waitFor(() => {
      expect(removeLine).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByText(/salió mal/)).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Quitar Hospedaje" }));
    await fireEvent.press(screen.getByRole("button", { name: "Sí, quitar" }));
    expect(await screen.findByText("Esta solicitud ya no admite cambios.")).toBeTruthy();
  });

  describe("in review, with a receipt accounting rejected", () => {
    const IN_REVIEW: ExpenseDetail = {
      ...ADVANCE_DETAIL,
      canAddProof: false,
      canSubmitProof: false,
      request: { ...ADVANCE_DETAIL.request, status: "in_review", statusLabel: "En revisión" },
      lines: ADVANCE_DETAIL.lines.map((line) => (line.id === "l-2" ? { ...line, status: "rejected", rejectionReason: "El ticket no se lee." } : line)),
    };

    it("names the state on its card, not «Entregado», while accounting reviews it", async () => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue(IN_REVIEW);
      await renderAdvance();

      expect(await screen.findByText("En revisión · Visita a la planta de Monterrey")).toBeTruthy();
      expect(screen.queryByText(/^Entregado ·/)).toBeNull();
    });

    it("says why it was rejected, and offers another receipt or to take it off, only on that one", async () => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue(IN_REVIEW);
      await renderAdvance();

      expect(await screen.findByText("El ticket no se lee.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Cambiar el comprobante de Alimentos" }));
      expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/capture", params: { attach: "l-2", request: ID } });
      expect(screen.getByRole("button", { name: "Quitar Alimentos" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: /Hospedaje/ })).toBeNull();
    });
  });

  describe("«No gasté nada»", () => {
    // It asked $5,000.00 and was handed $4,500.00: what goes back is what was handed.
    const UNSPENT: ExpenseDetail = {
      ...ADVANCE_DETAIL,
      request: { ...ADVANCE_DETAIL.request, released: "4500.00" },
      balance: { released: "4500.00", proven: "0.00", left: "4500.00", outcome: null, outcomeAmount: null, shortfallId: null },
      lines: [],
      canDeclareNothing: true,
      canSubmitProof: false,
    };

    it("is offered only when the server allows it", async () => {
      await renderAdvance();

      expect(await screen.findByText("Hospedaje")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "No gasté nada" })).toBeNull();
    });

    it("asks first, then says it after the face and reads the advance again", async () => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue(UNSPENT);
      jest.mocked(nothingSpent).mockResolvedValue({ kind: "sent", id: ID });
      await renderAdvance();

      await fireEvent.press(await screen.findByRole("button", { name: "No gasté nada" }));
      expect(screen.getByText("¿No gastó nada del anticipo?")).toBeTruthy();
      expect(screen.getByText("Devolverá los $4,500.00 completos y ya no podrá agregar gastos a este anticipo.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Sí, no gasté nada" }));

      await waitFor(() => {
        expect(fetchExpenseRequest).toHaveBeenCalledTimes(2);
      });
      expect(nothingSpent).toHaveBeenCalledWith(SESSION, ID, expect.any(Function));
    });

    it("does nothing when it is not confirmed, nor says anything when the face is cancelled", async () => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue(UNSPENT);
      jest.mocked(nothingSpent).mockRejectedValue(new ApiError("cancelled", 0));
      await renderAdvance();

      await fireEvent.press(await screen.findByRole("button", { name: "No gasté nada" }));
      await fireEvent.press(screen.getByRole("button", { name: "No" }));
      expect(nothingSpent).not.toHaveBeenCalled();

      await fireEvent.press(screen.getByRole("button", { name: "No gasté nada" }));
      await fireEvent.press(screen.getByRole("button", { name: "Sí, no gasté nada" }));
      await waitFor(() => {
        expect(nothingSpent).toHaveBeenCalledTimes(1);
      });
      expect(screen.queryByText(/salió mal/)).toBeNull();
    });

    it("says why the server did not take it", async () => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue(UNSPENT);
      jest.mocked(nothingSpent).mockResolvedValue({ kind: "refused", fields: { request: "Ya agregó gastos. Quítelos o envíe la comprobación." } });
      await renderAdvance();

      await fireEvent.press(await screen.findByRole("button", { name: "No gasté nada" }));
      await fireEvent.press(screen.getByRole("button", { name: "Sí, no gasté nada" }));

      expect(await screen.findByText("Ya agregó gastos. Quítelos o envíe la comprobación.")).toBeTruthy();
    });

    it("is not offered without signal", async () => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue(UNSPENT);
      await renderAdvance();
      expect(await screen.findByRole("button", { name: "No gasté nada" })).toBeTruthy();

      jest.mocked(fetchExpenseRequest).mockRejectedValue(new ApiError("network_error", 0));
      await client.refetchQueries();

      await waitFor(() => {
        expect(screen.queryByRole("button", { name: "No gasté nada" })).toBeNull();
      });
    });

    it("is not offered while an expense of it waits on the phone", async () => {
      jest.mocked(fetchExpenseRequest).mockResolvedValue(UNSPENT);
      useExpenseQueue.setState({ entries: [QUEUED] });
      await renderAdvance();

      expect(await screen.findByText("Alimentos")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "No gasté nada" })).toBeNull();
    });
  });

  it("does not take off its only expense", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...ADVANCE_DETAIL, lines: [FOOD] });
    await renderAdvance();

    expect(await screen.findByRole("button", { name: "Cambiar el comprobante de Alimentos" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Quitar Alimentos" })).toBeNull();
  });

  it("corrects an expense of it on the phone the server did not take, and takes it off without the face", async () => {
    jest.mocked(discardExpense).mockResolvedValue();
    useExpenseQueue.setState({ entries: [keptAs({ ...QUEUED, fields: { ...QUEUED.fields, categoryId: "c-food", amount: "250.00" } }, "No se pudo subir este gasto.")] });
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...ADVANCE_DETAIL, lines: ADVANCE_DETAIL.lines.filter((line) => line.id !== "l-2") });
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: "Corregir Alimentos" }));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/capture", params: { edit: "q-1" } });

    await fireEvent.press(screen.getByRole("button", { name: "Quitar Alimentos" }));
    expect(screen.getByText("Se borra de este teléfono con su comprobante. No se puede deshacer.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Sí, quitar" }));

    await waitFor(() => {
      expect(discardExpense).toHaveBeenCalledWith("alba", "q-1");
    });
    expect(authenticateAsync).not.toHaveBeenCalled();
  });
});

/** Its first expense went past the policy and says nothing of why yet. */
const UNEXPLAINED = { ...ADVANCE_DETAIL, lines: ADVANCE_DETAIL.lines.map((line) => (line.id === "l-1" ? { ...line, overrunReason: null } : line)) };
const SEND = "Enviar comprobación";

function sendButton() {
  return screen.getByRole("button", { name: SEND });
}

describe("Enviar comprobación", () => {
  beforeEach(() => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(ADVANCE_DETAIL);
  });

  it("sends it after the face, falls the stamp with what went, and Listo shows it with accounting", async () => {
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: SEND }));

    expect(submitProof).toHaveBeenCalledWith(SESSION, ID, {}, expect.any(Function));
    expect(await screen.findByText("Comprobación enviada")).toBeTruthy();
    expect(screen.getByLabelText(/^Sello: comprobación enviada, \$3,350.00, a las /)).toBeTruthy();
    expect(screen.getByText("$3,350.00 en 2 gastos, de un anticipo de $5,000.00. Contabilidad revisa cada comprobante.")).toBeTruthy();

    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...ADVANCE_DETAIL, canAddProof: false, canSubmitProof: false, request: { ...ADVANCE_DETAIL.request, status: "in_review", statusLabel: "En revisión" } });
    await fireEvent.press(screen.getByRole("button", { name: "Listo" }));

    expect(await screen.findByText("Contabilidad revisa cada comprobante.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: SEND })).toBeNull();
    expect(screen.queryByRole("button", { name: "Agregar gasto" })).toBeNull();
  });

  it("reads the advance and the lists again as soon as the server took it, before «Listo»", async () => {
    await renderAdvance();
    await screen.findByRole("button", { name: SEND });
    const invalidate = jest.spyOn(client, "invalidateQueries");

    await fireEvent.press(sendButton());

    expect(await screen.findByText("Comprobación enviada")).toBeTruthy();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["expenses"] });
    expect(screen.getByRole("button", { name: "Listo" })).toBeTruthy();
  });

  it("counts on the stamp only what the server has, and says what is paid back when it went past", async () => {
    useExpenseQueue.setState({ entries: [{ ...QUEUED, target: { kind: "pending" } }] });
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...ADVANCE_DETAIL, lines: [...ADVANCE_DETAIL.lines, { ...FOOD, id: "l-9", amount: "2100.00" }] });
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: SEND }));

    expect(await screen.findByText("$5,450.00 en 3 gastos, de un anticipo de $5,000.00. Contabilidad revisa cada comprobante.")).toBeTruthy();
    expect(screen.getByText("Si acepta todo, le pagamos los $450.00 que faltaron.")).toBeTruthy();
  });

  it("cannot go while a receipt is missing", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(MISSING);
    await renderAdvance();

    expect((await screen.findByRole("button", { name: SEND })).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("cannot go while an expense of it waits on the phone", async () => {
    useExpenseQueue.setState({ entries: [QUEUED] });
    await renderAdvance();

    expect((await screen.findByRole("button", { name: SEND })).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("can go while an expense of it the server did not take stays on the phone, which says why", async () => {
    useExpenseQueue.setState({ entries: [keptAs(QUEUED, "La categoría ya no existe.")] });
    await renderAdvance();

    expect((await screen.findByRole("button", { name: SEND })).props.accessibilityState).toMatchObject({ disabled: false });
    expect(within(screen.getByTestId("advance-lines")).getByText("No se pudo subir")).toBeTruthy();
    expect(within(screen.getByTestId("advance-lines")).getByText("La categoría ya no existe.")).toBeTruthy();
  });

  it("cannot go while an expense of it is going up", async () => {
    useExpenseQueue.setState({ entries: [QUEUED], uploading: new Set(["q-1"]) });
    await renderAdvance();

    expect((await screen.findByRole("button", { name: SEND })).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("cannot go without signal", async () => {
    await renderAdvance();
    expect((await screen.findByRole("button", { name: SEND })).props.accessibilityState).toMatchObject({ disabled: false });

    jest.mocked(fetchExpenseRequest).mockRejectedValue(new ApiError("network_error", 0));
    await client.refetchQueries();

    await waitFor(() => {
      expect(sendButton().props.accessibilityState).toMatchObject({ disabled: true });
    });
    expect(screen.getByText("Sin señal: lo que agregue se sube al volver")).toBeTruthy();
  });

  it("asks why for each expense past the policy that says nothing, and sends it with the reasons", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(UNEXPLAINED);
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: SEND }));
    expect(submitProof).not.toHaveBeenCalled();
    const why = screen.getByLabelText("¿Por qué se pasó?");

    await fireEvent.press(sendButton());
    expect(screen.getByText("Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó.")).toBeTruthy();
    expect(submitProof).not.toHaveBeenCalled();

    await fireEvent.changeText(why, "Era temporada de feria");
    await fireEvent.press(sendButton());

    expect(submitProof).toHaveBeenCalledWith(SESSION, ID, { "l-1": "Era temporada de feria" }, expect.any(Function));
  });

  it("asks why under an expense the phone did not flag when the server refuses it for that, keeps asking while it is written, and sends it", async () => {
    jest.mocked(submitProof)
      .mockResolvedValueOnce({ kind: "refused", fields: { "lines.l-2.overrun_reason": "Diga por qué se pasó de la política." } })
      .mockResolvedValueOnce({ kind: "sent", id: ID });
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: SEND }));
    expect(await screen.findByText("Diga por qué se pasó de la política.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("¿Por qué se pasó?"), "E");
    expect(screen.queryByText("Diga por qué se pasó de la política.")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("¿Por qué se pasó?"), "Era de noche.");
    await fireEvent.press(sendButton());

    expect(await screen.findByText("Comprobación enviada")).toBeTruthy();
    expect(jest.mocked(submitProof).mock.calls[1]?.[2]).toEqual({ "l-2": "Era de noche." });
  });

  it("says what the server refused under each expense, and the rest on the whole", async () => {
    jest.mocked(submitProof).mockResolvedValue({ kind: "refused", fields: { "lines.l-2.receipt": "El ticket no se lee.", request: "Este anticipo ya no se puede comprobar." } });
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: SEND }));

    expect(await within(screen.getByTestId("advance-lines")).findByText("El ticket no se lee.")).toBeTruthy();
    expect(screen.getByText("Este anticipo ya no se puede comprobar.")).toBeTruthy();
    expect(screen.queryByText("Comprobación enviada")).toBeNull();
  });

  it("says nothing when the face is cancelled", async () => {
    jest.mocked(submitProof).mockRejectedValue(new ApiError("cancelled", 0));
    await renderAdvance();

    await fireEvent.press(await screen.findByRole("button", { name: SEND }));

    await waitFor(() => {
      expect(sendButton().props.accessibilityState).toMatchObject({ disabled: false });
    });
    expect(screen.queryByText("Comprobación enviada")).toBeNull();
  });
});

/** The reimbursement of what was missing (`shortfallId`). */
const DETAIL_OF_CHILD = { ...DETAIL, request: { ...DETAIL.request, id: "r-9", reason: "Lo que faltó de Visita a la planta de Monterrey" } };

const ACCEPTED = ADVANCE_DETAIL.lines.map((line) => ({ ...line, status: "accepted", accepted: line.amount }));

function closed(outcome: "return" | "pay" | "exact", status: string, balance: Partial<NonNullable<typeof ADVANCE_DETAIL.balance>> = {}) {
  return {
    ...ADVANCE_DETAIL,
    canAddProof: false,
    canSubmitProof: false,
    lines: ACCEPTED,
    request: { ...ADVANCE_DETAIL.request, status, statusLabel: "Aprobada" },
    balance: { released: "5000.00", proven: "4350.00", left: "650.00", outcome, outcomeAmount: "650.00", shortfallId: null, ...balance },
  };
}

describe("Cómo terminó un anticipo", () => {
  it("says what to return when money was left over, until accounting confirms it", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(closed("return", "approved"));
    await renderAdvance();

    expect(await screen.findByText("Devolver")).toBeTruthy();
    expect(screen.getByText("$650.00")).toBeTruthy();
    expect(screen.getByText("Por devolver")).toBeTruthy();
    expect(screen.getByText("Le entregaron $5,000.00 y contabilidad aceptó $4,350.00.")).toBeTruthy();
    expect(screen.getByLabelText("Entregado: $5,000, listo")).toBeTruthy();
    expect(screen.getByLabelText("Aceptado: $4,350, listo")).toBeTruthy();
    expect(screen.getByLabelText("Devuelto: lo tiene ahora")).toBeTruthy();
    expect(screen.getByText("Devuelva lo que sobró como le indique contabilidad. Ella confirma aquí cuando lo reciba.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Enviar comprobación" })).toBeNull();
    expect(fetchExpenseRequest).toHaveBeenCalledTimes(1);
  });

  it("says each expense was accepted, and why one was rejected", async () => {
    const [hotel, food] = ACCEPTED;
    if (hotel === undefined || food === undefined) throw new Error("no lines");
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...closed("return", "approved"), lines: [hotel, { ...food, status: "rejected", accepted: null, rejectionReason: "El ticket no se lee." }] });
    await renderAdvance();

    expect(await screen.findByText("Gastos del anticipo · 2")).toBeTruthy();
    // What accounting decided goes under the amount, like in a reimbursement; under the category, its day and receipt.
    // «Aceptado» is also the middle box of the steps.
    expect(screen.getAllByText("Aceptado")).toHaveLength(2);
    expect(screen.getByText("Rechazado")).toBeTruthy();
    expect(screen.queryByText("28 oct · Aceptado")).toBeNull();
    expect(screen.getByText("El ticket no se lee.")).toBeTruthy();
  });

  it("says how much of an expense was accepted, when it was less than asked", async () => {
    const [hotel, food] = ACCEPTED;
    if (hotel === undefined || food === undefined) throw new Error("no lines");
    jest.mocked(fetchExpenseRequest).mockResolvedValue({ ...closed("return", "approved"), lines: [{ ...hotel, accepted: "2500.00" }, food] });
    await renderAdvance();

    expect(await screen.findByText("Se aceptaron $2,500.00 de $3,000.00. La diferencia la cubre usted.")).toBeTruthy();
    expect(screen.getByText("$2,500.00")).toBeTruthy();
    expect(screen.getByLabelText("Pidió $3,000.00")).toBeTruthy();
    expect(screen.getByText("Aceptado en parte")).toBeTruthy();
  });

  it("says it was returned once settled", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(closed("return", "settled"));
    await renderAdvance();

    // The badge, and the last box.
    expect(await screen.findAllByText("Devuelto")).toHaveLength(2);
    expect(screen.getByLabelText("Devuelto: listo")).toBeTruthy();
    expect(screen.queryByText("Por devolver")).toBeNull();
    expect(screen.queryByText(/Devuelva lo que sobró/)).toBeNull();
  });

  it("pays what was missing as a reimbursement, and says when that one was paid", async () => {
    const pay = closed("pay", "settled", { proven: "5450.00", left: "0.00", outcomeAmount: "450.00", shortfallId: "r-9" });
    jest.mocked(fetchExpenseRequest).mockImplementation((_slug, _token, id) => Promise.resolve(id === "r-9" ? { ...DETAIL_OF_CHILD, request: { ...DETAIL_OF_CHILD.request, status: "awaiting_manager" } } : pay));
    await renderAdvance();

    expect(await screen.findByText("Le pagamos")).toBeTruthy();
    expect(screen.getByText("$450.00")).toBeTruthy();
    expect(await screen.findByText("Le debemos")).toBeTruthy();
    expect(screen.getByText("Gastó $5,450.00 de un anticipo de $5,000.00.")).toBeTruthy();
    expect(screen.getByText("Lo que faltó va como reembolso: primero lo ve su jefe. Le avisamos cuando se lo paguen.")).toBeTruthy();
    expect(fetchExpenseRequest).toHaveBeenCalledWith("alba", "s-1", "r-9");
  });

  it("says Pagado once the reimbursement of what was missing is settled", async () => {
    const pay = closed("pay", "settled", { proven: "5450.00", left: "0.00", outcomeAmount: "450.00", shortfallId: "r-9" });
    jest.mocked(fetchExpenseRequest).mockImplementation((_slug, _token, id) => Promise.resolve(id === "r-9" ? { ...DETAIL_OF_CHILD, request: { ...DETAIL_OF_CHILD.request, status: "settled" } } : pay));
    await renderAdvance();

    expect(await screen.findByLabelText("Pagado: listo")).toBeTruthy();
    expect(screen.getAllByText("Pagado")).toHaveLength(2);
    expect(screen.queryByText("Le debemos")).toBeNull();
  });

  it("closes it when what was spent is what was handed", async () => {
    jest.mocked(fetchExpenseRequest).mockResolvedValue(closed("exact", "settled", { proven: "5000.00", left: "0.00", outcomeAmount: null }));
    await renderAdvance();

    expect(await screen.findByText("Comprobado completo")).toBeTruthy();
    expect(screen.getAllByText("Cerrado")).toHaveLength(2);
    expect(screen.getByText("Gastó lo mismo que le entregaron.")).toBeTruthy();
    expect(screen.getByLabelText("Cerrado: Listo, listo")).toBeTruthy();
    expect(screen.getByText("No debe nada y no le debemos. El anticipo queda cerrado.")).toBeTruthy();
  });
});
