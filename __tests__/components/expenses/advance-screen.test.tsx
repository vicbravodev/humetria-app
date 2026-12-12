import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import type { ReactNode } from "react";

import DetailScreen from "../../../components/expenses/detail-screen";
import { useExpenseQueue } from "../../../hooks/use-expense-queue";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { submitProof } from "../../../lib/expense-advances";
import { cancelExpense, fetchExpenseRequest } from "../../../lib/expenses";
import { newEntry } from "../../../lib/expenses-offline/entry";
import { ADVANCE_ASKED, ADVANCE_DETAIL } from "../../support/expenses";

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
