import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { authenticateAsync } from "expo-local-authentication";
import { router } from "expo-router";
import type { ReactNode } from "react";

import PendingScreen, { PendingSheet } from "../../../components/expenses/pending-sheet";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { movePending, updatePending } from "../../../lib/expense-drafts";
import type { Draft } from "../../../lib/expenses";
import { ADVANCE_DETAIL, DRAFTS, EXPENSES, OPEN_ADVANCE } from "../../support/expenses";

jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
const mockRoute: { params: Record<string, string>; expenses: unknown } = { params: {}, expenses: undefined };
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => mockRoute.params }));
jest.mock("../../../hooks/use-expenses", () => ({ useExpenses: () => ({ data: mockRoute.expenses, error: null, refetch: () => undefined }) }));
jest.mock("../../../lib/expense-drafts", () => ({
  ...jest.requireActual<typeof import("../../../lib/expense-drafts")>("../../../lib/expense-drafts"),
  updatePending: jest.fn(),
  movePending: jest.fn(),
}));
jest.mock("@expo/ui/swift-ui", () => ({ Host: ({ children }: { children: ReactNode }) => children, DatePicker: () => null }));
jest.mock("@expo/ui/swift-ui/modifiers", () => ({ datePickerStyle: jest.fn(), labelsHidden: jest.fn(), environment: jest.fn() }));
jest.mock("@expo/ui/jetpack-compose", () => ({ Host: () => null, DatePickerDialog: () => null }));

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const DATA = { ...EXPENSES, offline: false };
const [FIRST] = DRAFTS;
if (FIRST === undefined) throw new Error("no draft");
const HOTEL: Draft = FIRST;
const [ADVANCE_LINE] = ADVANCE_DETAIL.lines;
if (ADVANCE_LINE === undefined) throw new Error("no line");
const onClose = jest.fn();
const onSaved = jest.fn();

async function open(data = DATA, draft = HOTEL) {
  await render(<PendingSheet session={SESSION} expenses={data} draft={draft} onClose={onClose} onSaved={onSaved} />);
}

function save() {
  return fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }));
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(authenticateAsync).mockResolvedValue({ success: true });
  jest.mocked(updatePending).mockResolvedValue({ kind: "saved", pending: HOTEL });
});

describe("Un gasto de «Por enviar»", () => {
  it("asks the same three questions as a new one, with what it has", async () => {
    await open();

    expect(screen.getByText("Un gasto")).toBeTruthy();
    expect(screen.getByLabelText("¿Cuánto pagó?").props.value).toBe("3000.00");
    expect(screen.getByRole("radio", { name: "Hospedaje" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole("radio", { name: "Otro día" }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it("checks «Hoy» or «Ayer» when it was spent then", async () => {
    await open(DATA, { ...HOTEL, spentOn: "2026-11-01" });

    expect(screen.getByRole("radio", { name: "Ayer" }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it("sends only what changed, after the face on the phone, and closes", async () => {
    await open();
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "2800");
    await fireEvent.press(screen.getByRole("radio", { name: "Ayer" }));

    await save();

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(authenticateAsync).toHaveBeenCalledWith({ promptMessage: "Confirme que es usted para corregir el gasto" });
    expect(updatePending).toHaveBeenCalledWith(SESSION, HOTEL.id, { amount: "2800", spentOn: "2026-11-01" });
  });

  it("sends the category when it changed", async () => {
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));

    await save();

    await waitFor(() => {
      expect(updatePending).toHaveBeenCalledWith(SESSION, HOTEL.id, { categoryId: "c-food" });
    });
  });

  it("closes without the face when nothing changed, the same amount written another way included", async () => {
    await open();
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "3,000");

    await save();

    expect(onClose).toHaveBeenCalled();
    expect(authenticateAsync).not.toHaveBeenCalled();
    expect(updatePending).not.toHaveBeenCalled();
  });

  it("sends nothing when the face is cancelled, and the sheet stays", async () => {
    jest.mocked(authenticateAsync).mockResolvedValue({ success: false, error: "user_cancel" });
    await open();
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "2800");

    await save();

    await waitFor(() => {
      expect(authenticateAsync).toHaveBeenCalled();
    });
    expect(updatePending).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("says what the server refused under its field, and the rest under the questions", async () => {
    jest.mocked(updatePending).mockResolvedValue({ kind: "refused", fields: {
      amount: "El monto de este gasto pasa del total de la factura.",
      category_id: "Esa categoría ya no está disponible. Elija otra.",
      spent_on: "El día del gasto no puede ser después de hoy.",
      request: "No fue posible guardar su gasto. Avise a Recursos Humanos.",
    } });
    await open();
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "3200");

    await save();

    expect(await screen.findByText("El monto de este gasto pasa del total de la factura.")).toBeTruthy();
    expect(screen.getByText("Esa categoría ya no está disponible. Elija otra.")).toBeTruthy();
    expect(screen.getByText("El día del gasto no puede ser después de hoy.")).toBeTruthy();
    expect(screen.getByText("No fue posible guardar su gasto. Avise a Recursos Humanos.")).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("says when the connection failed", async () => {
    jest.mocked(updatePending).mockRejectedValue(new ApiError("network_error", 0));
    await open();
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "2800");

    await save();

    expect(await screen.findByText(/conexión|señal/)).toBeTruthy();
  });

  it("says what proves it, and changes its receipt through the camera", async () => {
    await open();

    expect(screen.getByText("Factura XML · HOTEL DE PRUEBA")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cambiar comprobante" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/capture", params: { attach: HOTEL.id } });
  });

  it("adds the receipt it waits for", async () => {
    const [, food] = DRAFTS;
    if (food === undefined) throw new Error("no draft");
    await open(DATA, food);

    expect(screen.getByText("Falta comprobante")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Agregar comprobante" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/expenses/capture", params: { attach: food.id } });
  });

  it("changes nothing with Gastos off in the center", async () => {
    await open({ ...DATA, frozen: true, canAsk: false });

    expect(screen.getByText("Gastos está apagado en su centro: este gasto queda como está hasta que lo vuelvan a prender.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar cambios" }).props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByRole("button", { name: "Cambiar comprobante" }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("changes nothing without signal", async () => {
    await open({ ...DATA, offline: true });

    expect(screen.getByText("Para corregir este gasto hace falta señal. Inténtelo cuando vuelva.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar cambios" }).props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByRole("button", { name: "Cambiar comprobante" }).props.accessibilityState).toMatchObject({ disabled: true });
  });
});

describe("Pasar al anticipo", () => {
  const LINE = { ...ADVANCE_LINE, id: HOTEL.id };
  const SECOND = { ...OPEN_ADVANCE, id: "a-2", reason: "Feria en León", left: "800.00" };

  beforeEach(() => {
    jest.mocked(movePending).mockResolvedValue({ kind: "moved", line: LINE });
  });

  it("is not offered without an advance being proven", async () => {
    await open();

    expect(screen.queryByRole("button", { name: "Pasar al anticipo" })).toBeNull();
  });

  it("moves it to the only advance after the face, and closes", async () => {
    await open({ ...DATA, openAdvances: [OPEN_ADVANCE] });

    expect(screen.getByText("Anticipo «Visita a la planta de Monterrey» · le quedan $3,500.00")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Pasar al anticipo" }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(movePending).toHaveBeenCalledWith(SESSION, HOTEL.id, { requestId: OPEN_ADVANCE.id }, expect.any(Function));
  });

  it("asks which advance when there are several, the first chosen", async () => {
    await open({ ...DATA, openAdvances: [OPEN_ADVANCE, SECOND] });

    expect(screen.getByText("¿A qué anticipo?")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Visita a la planta de Monterrey" }).props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByRole("radio", { name: "Feria en León" }));
    expect(screen.getByText("Anticipo «Feria en León» · le quedan $800.00")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Pasar al anticipo" }));

    await waitFor(() => {
      expect(movePending).toHaveBeenCalledWith(SESSION, HOTEL.id, { requestId: "a-2" }, expect.any(Function));
    });
  });

  it("says why the advance did not take it", async () => {
    jest.mocked(movePending).mockResolvedValue({ kind: "refused", fields: { request_id: "Este anticipo ya no admite gastos: ya se envió a revisión." } });
    await open({ ...DATA, openAdvances: [OPEN_ADVANCE] });

    await fireEvent.press(screen.getByRole("button", { name: "Pasar al anticipo" }));

    expect(await screen.findByText("Este anticipo ya no admite gastos: ya se envió a revisión.")).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("says nothing when the face is cancelled", async () => {
    jest.mocked(movePending).mockRejectedValue(new ApiError("cancelled", 0));
    await open({ ...DATA, openAdvances: [OPEN_ADVANCE] });

    await fireEvent.press(screen.getByRole("button", { name: "Pasar al anticipo" }));

    await waitFor(() => {
      expect(movePending).toHaveBeenCalled();
    });
    expect(screen.queryByText(/salió mal|conexión|señal/)).toBeNull();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("is off with Gastos off in the center, and without signal", async () => {
    await open({ ...DATA, frozen: true, openAdvances: [OPEN_ADVANCE] });
    expect(screen.getByRole("button", { name: "Pasar al anticipo" }).props.accessibilityState).toMatchObject({ disabled: true });

    await open({ ...DATA, offline: true, openAdvances: [OPEN_ADVANCE] });
    expect(screen.getByRole("button", { name: "Pasar al anticipo" }).props.accessibilityState).toMatchObject({ disabled: true });
  });
});

describe("expenses/pending", () => {
  const client = new QueryClient();

  async function openRoute(id: string) {
    mockRoute.params = { id };
    mockRoute.expenses = DATA;
    useSession.setState({ session: SESSION });
    await render(
      <QueryClientProvider client={client}>
        <PendingScreen />
      </QueryClientProvider>,
    );
  }

  it("opens the expense of the address, and reads the list again once it is saved", async () => {
    const invalidate = jest.spyOn(client, "invalidateQueries");
    await openRoute(HOTEL.id);
    expect(screen.getByLabelText("¿Cuánto pagó?").props.value).toBe("3000.00");
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "2800");

    await save();

    await waitFor(() => {
      expect(router.back).toHaveBeenCalled();
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["expenses"] });
  });

  it("says when the expense is no longer in «Por enviar»", async () => {
    await openRoute("gone");

    expect(screen.getByText("Este gasto ya no está en «Por enviar».")).toBeTruthy();
  });
});
