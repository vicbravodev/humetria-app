import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { authenticateAsync } from "expo-local-authentication";
import { router } from "expo-router";
import type { ReactNode } from "react";

import ExpensesScreen from "../../../components/expenses/expenses-screen";
import { discardExpense, useExpenseQueue } from "../../../hooks/use-expense-queue";
import { keepExpensesCopy } from "../../../hooks/use-expenses";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { deletePending } from "../../../lib/expense-drafts";
import { fetchExpenses, type Expenses } from "../../../lib/expenses";
import { keptAs, newEntry } from "../../../lib/expenses-offline/entry";
import { DRAFTS, EXPENSES, OPEN_ADVANCE } from "../../support/expenses";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Warning: "warning" },
}));
// The phone's key: the copy of «Mis gastos» is kept for the person on this phone.
jest.mock("../../../lib/auth", () => ({
  ...jest.requireActual<typeof import("../../../lib/auth")>("../../../lib/auth"),
  readDevice: () => Promise.resolve({ deviceKeyId: "k" }),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));
jest.mock("../../../hooks/use-expense-queue", () => ({
  ...jest.requireActual<typeof import("../../../hooks/use-expense-queue")>("../../../hooks/use-expense-queue"),
  discardExpense: jest.fn(),
}));
jest.mock("../../../lib/expense-drafts", () => ({
  ...jest.requireActual<typeof import("../../../lib/expense-drafts")>("../../../lib/expense-drafts"),
  deletePending: jest.fn(),
}));
jest.mock("../../../lib/expenses", () => ({
  ...jest.requireActual<typeof import("../../../lib/expenses")>("../../../lib/expenses"),
  fetchExpenses: jest.fn(),
}));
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

const QUEUED = newEntry({
  id: "q-1", owner: "k", createdAt: 1, target: { kind: "pending" },
  fields: { amount: "120.00", categoryId: "c-food", spentOn: "2026-11-02", description: "", overrunReason: "" },
  files: { invoice: null, receipt: { path: "expenses/q-1.jpg", name: "comprobante.jpg", kind: "photo" } },
});

async function renderExpenses(expenses: Expenses = EXPENSES) {
  jest.mocked(fetchExpenses).mockResolvedValue(expenses);
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <ExpensesScreen />
    </QueryClientProvider>,
  );
  await screen.findByText("Enviados");
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  useExpenseQueue.setState({ entries: [], uploading: new Set() });
});

describe("Mis gastos", () => {
  describe("«Por enviar»", () => {
    it("puts what waits on the phone first, then the server's, in one card that says it is on the portal too", async () => {
      useExpenseQueue.setState({ entries: [QUEUED] });
      await renderExpenses();

      const card = screen.getByTestId("to-send");
      expect(within(card).getByText("Por enviar")).toBeTruthy();
      expect(within(card).getByText("También en el portal web")).toBeTruthy();
      const titles = within(card).getAllByText(/^(Alimentos|Hospedaje)$/);
      expect(titles.map((node) => node.children.filter((child) => typeof child === "string").join(""))).toEqual(["Alimentos", "Hospedaje", "Alimentos"]);
      expect(within(card).getByText("Hoy · Foto del ticket")).toBeTruthy();
      expect(within(card).getByText("Por subir · Se sube solo al volver la señal")).toBeTruthy();
      expect(within(card).getByText("30 oct · Factura XML")).toBeTruthy();
    });

    it("counts the server's and adds the server's total, never the phone's", async () => {
      useExpenseQueue.setState({ entries: [QUEUED] });
      await renderExpenses();

      expect(screen.getByText("2 gastos · 1 sin comprobante")).toBeTruthy();
      expect(screen.getByText("$3,350.00")).toBeTruthy();
    });

    it("asks for the receipt of the one without it", async () => {
      await renderExpenses();

      expect(screen.getByText(/Falta comprobante/)).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Agregar comprobante a Alimentos" }));

      expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/capture", params: { attach: "1c7a0d3f-8e2b-4d4c-af90-2b3c4d5e6f70" } });
    });

    it("opens one of the server's to correct it", async () => {
      await renderExpenses();

      await fireEvent.press(screen.getByRole("button", { name: "Corregir Hospedaje" }));

      expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/pending", params: { id: "0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f" } });
    });

    it("takes one of the server's off after a red question, without the face, and reads the list again", async () => {
      jest.mocked(deletePending).mockResolvedValue({ kind: "deleted" });
      await renderExpenses();

      await fireEvent.press(screen.getByRole("button", { name: "Quitar Alimentos" }));
      expect(screen.getByText("¿Quitar Alimentos de $350.00?")).toBeTruthy();
      expect(screen.getByText("Se borra de «Por enviar» con su comprobante. No se puede deshacer.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Sí, quitar" }));

      await waitFor(() => {
        expect(fetchExpenses).toHaveBeenCalledTimes(2);
      });
      expect(deletePending).toHaveBeenCalledWith({ slug: "alba", name: "Ximena Chávez", token: "s-1" }, "1c7a0d3f-8e2b-4d4c-af90-2b3c4d5e6f70");
      expect(authenticateAsync).not.toHaveBeenCalled();
    });

    it("keeps it when the person says no", async () => {
      await renderExpenses();

      await fireEvent.press(screen.getByRole("button", { name: "Quitar Alimentos" }));
      await fireEvent.press(screen.getByRole("button", { name: "No" }));

      expect(screen.queryByText("¿Quitar Alimentos de $350.00?")).toBeNull();
      expect(deletePending).not.toHaveBeenCalled();
    });

    it("says why the server did not take it off", async () => {
      jest.mocked(deletePending).mockResolvedValue({ kind: "refused", fields: { request: "Gastos está apagado en su centro. Sus gastos se guardan sin cambios hasta que lo vuelvan a prender." } });
      await renderExpenses();

      await fireEvent.press(screen.getByRole("button", { name: "Quitar Alimentos" }));
      await fireEvent.press(screen.getByRole("button", { name: "Sí, quitar" }));

      expect(await screen.findByText("Gastos está apagado en su centro. Sus gastos se guardan sin cambios hasta que lo vuelvan a prender.")).toBeTruthy();
    });

    it("offers to take none off with Gastos off in the center", async () => {
      await renderExpenses({ ...EXPENSES, frozen: true });

      expect(screen.getByRole("button", { name: "Corregir Alimentos" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Quitar Alimentos" })).toBeNull();
    });

    it("offers to take none off without signal", async () => {
      await keepExpensesCopy("alba", EXPENSES);
      jest.mocked(fetchExpenses).mockRejectedValue(new ApiError("network_error", 0));
      const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
      await render(
        <QueryClientProvider client={client}>
          <ExpensesScreen />
        </QueryClientProvider>,
      );

      expect(await screen.findByRole("button", { name: "Corregir Alimentos" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Quitar Alimentos" })).toBeNull();
    });

    it("corrects one on the phone the server did not take, through the camera's sheet", async () => {
      useExpenseQueue.setState({ entries: [keptAs(QUEUED, "Esa categoría ya no está disponible. Elija otra.")] });
      await renderExpenses({ ...EXPENSES, pending: { data: [], total: "0.00", missingReceipts: 0 } });

      await fireEvent.press(screen.getByRole("button", { name: "Corregir Alimentos" }));

      expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/capture", params: { edit: "q-1" } });
    });

    it("takes one on the phone off after a red question, without the face", async () => {
      jest.mocked(discardExpense).mockResolvedValue();
      useExpenseQueue.setState({ entries: [keptAs(QUEUED, "Esa categoría ya no está disponible. Elija otra.")] });
      await renderExpenses({ ...EXPENSES, pending: { data: [], total: "0.00", missingReceipts: 0 } });

      await fireEvent.press(screen.getByRole("button", { name: "Quitar Alimentos" }));
      expect(screen.getByText("¿Quitar Alimentos de $120.00?")).toBeTruthy();
      expect(screen.getByText("Se borra de este teléfono con su comprobante. No se puede deshacer.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Sí, quitar" }));

      await waitFor(() => {
        expect(discardExpense).toHaveBeenCalledWith("alba", "q-1");
      });
      expect(authenticateAsync).not.toHaveBeenCalled();
    });

    it("offers nothing on one on the phone that waits for signal", async () => {
      useExpenseQueue.setState({ entries: [QUEUED] });
      await renderExpenses({ ...EXPENSES, pending: { data: [], total: "0.00", missingReceipts: 0 } });

      expect(screen.queryByRole("button", { name: "Corregir Alimentos" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Quitar Alimentos" })).toBeNull();
    });

    it("asks for the reimbursement", async () => {
      await renderExpenses();

      await fireEvent.press(screen.getByRole("button", { name: "Pedir reembolso" }));

      expect(router.push).toHaveBeenCalledWith("/expenses/send");
    });

    it("turns «Pedir reembolso» off when no expense has its receipt", async () => {
      const [, without] = DRAFTS;
      if (without === undefined) throw new Error("no draft");
      await renderExpenses({ ...EXPENSES, pending: { data: [without], total: "350.00", missingReceipts: 1 } });

      expect(screen.getByRole("button", { name: "Pedir reembolso" }).props.accessibilityState).toMatchObject({ disabled: true });
    });

    it("without signal shows the last copy, says so and turns «Pedir reembolso» off", async () => {
      await keepExpensesCopy("alba", EXPENSES);
      jest.mocked(fetchExpenses).mockRejectedValue(new ApiError("network_error", 0));
      const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
      await render(
        <QueryClientProvider client={client}>
          <ExpensesScreen />
        </QueryClientProvider>,
      );

      expect(await screen.findByText("Sin señal: lo que agregue se sube al volver")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Pedir reembolso" }).props.accessibilityState).toMatchObject({ disabled: true });
      expect(screen.queryByText("Dinero antes de gastar")).toBeNull();
      expect(screen.getByRole("button", { name: "Agregar gasto" })).toBeTruthy();
    });

    it("says when Gastos is off in the person's center, and offers no new expense", async () => {
      await renderExpenses({ ...EXPENSES, frozen: true });

      expect(screen.getByText("Gastos está apagado en su centro. Aquí sigue viendo lo que ya pidió.")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Agregar gasto" })).toBeNull();
      expect(screen.getByRole("button", { name: "Pedir reembolso" }).props.accessibilityState).toMatchObject({ disabled: true });
      expect(screen.queryByRole("button", { name: /^Agregar comprobante a/ })).toBeNull();
    });
  });

  describe("«Enviados»", () => {
    it("says the reason, the amount and the days of each reimbursement, with its state, and opens one", async () => {
      await renderExpenses();

      expect(screen.getByText("$3,350.00 · del 28 al 29 oct")).toBeTruthy();
      expect(screen.getByText("En revisión")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Visita a la planta de Monterrey, $3,350.00 · del 28 al 29 oct, En revisión" }));

      expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/[id]", params: { id: "r-1" } });
    });

    it("keeps an advance as it was", async () => {
      await renderExpenses();

      expect(screen.getByText("Anticipo · $1,500.50 · 10 de septiembre de 2026")).toBeTruthy();
      expect(screen.getByText("Liquidada")).toBeTruthy();
    });

    it("says on its row that a receipt was rejected, and the row opens the request", async () => {
      await renderExpenses({
        ...EXPENSES,
        attention: [{ id: "r-1", kind: "fix", reason: "Visita a la planta de Monterrey", startsOn: "2026-10-28", endsOn: "2026-10-29", released: null, proven: "3000.00", proofDueOn: null, rejected: 1, owed: null }],
      });

      expect(screen.getByText("Le rechazaron un comprobante. Tóquelo para cambiarlo.")).toBeTruthy();
      expect(screen.queryByText("Lo que espera de usted")).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: /^Visita a la planta de Monterrey,/ }));
      expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/[id]", params: { id: "r-1" } });
    });

    it("no longer sends an advance to the web portal", async () => {
      await renderExpenses({
        ...EXPENSES,
        attention: [{ id: "r-2", kind: "return", reason: "Curso en Saltillo", startsOn: "2026-09-10", endsOn: "2026-09-10", released: "1500.50", proven: "1000.00", proofDueOn: null, rejected: 0, owed: "500.50" }],
      });

      expect(screen.queryByText("Lo que espera de usted")).toBeNull();
      expect(screen.queryByText("Continúe en el portal web de Humetría.")).toBeNull();
    });

    it("says when the person has sent nothing yet", async () => {
      await renderExpenses({ ...EXPENSES, requests: { data: [], page: 1, lastPage: 1, total: 0 } });

      expect(screen.getByText("Aún no tiene solicitudes de gastos.")).toBeTruthy();
    });

    it("goes through the pages", async () => {
      await renderExpenses({ ...EXPENSES, requests: { ...EXPENSES.requests, lastPage: 2, total: 12 } });

      await fireEvent.press(screen.getByRole("button", { name: "Ver más antiguas" }));

      expect(fetchExpenses).toHaveBeenLastCalledWith("alba", "s-1", 2);
    });
  });

  it("adds an expense from the thumb's button, or from Fotos or the invoice's XML in its menu", async () => {
    await renderExpenses();

    await fireEvent.press(screen.getByRole("button", { name: "Agregar gasto" }));
    expect(router.push).toHaveBeenLastCalledWith("/expenses/capture");
    await fireEvent.press(screen.getByText("Elegir de Fotos"));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/expenses/capture", params: { from: "photos" } });
    await fireEvent.press(screen.getByText("Subir factura XML"));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/expenses/capture", params: { from: "xml" } });
  });

  describe("advances", () => {
    it("puts each advance being proven on top, with what is left and until when, and opens it", async () => {
      await renderExpenses({ ...EXPENSES, openAdvances: [OPEN_ADVANCE] });

      expect(screen.getByText("Entregado · Visita a la planta de Monterrey")).toBeTruthy();
      expect(screen.getByText("Le quedan por comprobar")).toBeTruthy();
      expect(screen.getByText("$3,500.00")).toBeTruthy();
      expect(screen.getByText("Compruébelo antes del 1 dic.")).toBeTruthy();
      const names = screen.getAllByRole("button").map((button) => String(button.props.accessibilityLabel ?? ""));
      const card = names.findIndex((name) => name.startsWith("Entregado · Visita a la planta de Monterrey"));
      expect(card).toBeGreaterThanOrEqual(0);
      expect(card).toBeLessThan(names.indexOf("Agregar comprobante a Alimentos"));

      await fireEvent.press(screen.getByRole("button", { name: /^Entregado · Visita a la planta de Monterrey/ }));

      expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/[id]", params: { id: OPEN_ADVANCE.id } });
    });

    it("offers to ask for an advance at the end, when it can be asked", async () => {
      await renderExpenses();

      expect(screen.getByText("Dinero antes de gastar")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: /^Pedir anticipo/ }));

      expect(router.push).toHaveBeenCalledWith("/expenses/advance");
    });

    it("does not offer to ask for one when it cannot be asked", async () => {
      await renderExpenses({ ...EXPENSES, canAskAdvance: false });

      expect(screen.queryByText("Dinero antes de gastar")).toBeNull();
    });

    it("still adds an expense to an advance when Gastos is off in the center", async () => {
      await renderExpenses({ ...EXPENSES, frozen: true, canAsk: false, openAdvances: [OPEN_ADVANCE] });

      expect(screen.getByRole("button", { name: "Agregar gasto" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Pedir reembolso" }).props.accessibilityState).toMatchObject({ disabled: true });
    });
  });

  it("says that what the person approves for the team stays on the web portal", async () => {
    await renderExpenses({ ...EXPENSES, teamPending: 2 });

    expect(screen.getByText("Lo que aprueba de su equipo sigue en el portal web.")).toBeTruthy();
  });

  it("offers no new expense where the person's center does not take them, and says so", async () => {
    await renderExpenses({ ...EXPENSES, canAsk: false });

    expect(screen.getByText("Pedir un reembolso nuevo no está disponible en su centro de trabajo. Aquí sigue viendo lo que ya pidió.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Agregar gasto" })).toBeNull();
  });

  it("says Gastos is no longer available when the company turned it off", async () => {
    jest.mocked(fetchExpenses).mockRejectedValue(new ApiError("not_found", 404));
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
    await render(
      <QueryClientProvider client={client}>
        <ExpensesScreen />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Gastos ya no está disponible")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Regresar" }));
    expect(router.back).toHaveBeenCalled();
  });
});
