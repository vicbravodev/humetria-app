import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Platform } from "react-native";

import AdvanceRequestScreen, { AdvanceRequestSheet } from "../../../components/expenses/advance-request-sheet";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { askAdvance } from "../../../lib/expense-advances";
import { EXPENSES } from "../../support/expenses";
import { MEXICO, phoneDate, TOKYO } from "../../support/phone-date";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { replace: jest.fn(), back: jest.fn() } }));
jest.mock("../../../lib/expense-advances", () => ({ askAdvance: jest.fn() }));
const mockState: { expenses: unknown } = { expenses: undefined };
jest.mock("../../../hooks/use-expenses", () => ({ useExpenses: () => ({ data: mockState.expenses, error: null, refetch: () => undefined }) }));
interface PickerProps {
  range?: { start?: Date };
  selectableDates?: { start?: Date };
  onDateChange?: (date: Date) => void;
  onDateSelected?: (date: Date) => void;
}
const mockPick: { next: Date } = { next: new Date(2026, 10, 2, 12) };
function mockSaid(date: Date | undefined): string {
  return date === undefined ? "" : `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
jest.mock("@expo/ui/swift-ui", () => {
  const { Pressable } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Host: ({ children }: { children: ReactNode }) => children,
    DatePicker: ({ range, onDateChange }: PickerProps) => (
      <Pressable accessibilityRole="adjustable" accessibilityLabel="día" accessibilityHint={mockSaid(range?.start)} onPress={() => onDateChange?.(mockPick.next)} />
    ),
  };
});
jest.mock("@expo/ui/swift-ui/modifiers", () => ({ datePickerStyle: jest.fn(), labelsHidden: jest.fn(), environment: jest.fn() }));
jest.mock("@expo/ui/jetpack-compose", () => {
  const { Pressable } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Host: ({ children }: { children: ReactNode }) => children,
    DatePickerDialog: ({ selectableDates, onDateSelected }: PickerProps) => (
      <Pressable accessibilityLabel="android-day" accessibilityHint={mockSaid(selectableDates?.start)} onPress={() => onDateSelected?.(mockPick.next)} />
    ),
  };
});

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const DATA = { ...EXPENSES, offline: false };
const onAsked = jest.fn();
const onClose = jest.fn();

async function open(data = DATA) {
  await render(<AdvanceRequestSheet session={SESSION} expenses={data} onAsked={onAsked} onClose={onClose} />);
}

async function concept(index: number, category: string, amount: string) {
  const box = screen.getByTestId(`concept-${String(index)}`);
  await fireEvent.press(within(box).getByRole("radio", { name: category }));
  await fireEvent.changeText(within(box).getByLabelText("Monto"), amount);
}

const originalOS = Platform.OS;
beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = "ios";
  mockPick.next = new Date(2026, 10, 2, 12);
  useSession.setState({ session: SESSION });
  jest.mocked(askAdvance).mockResolvedValue({ kind: "asked", id: "a-new" });
});
afterEach(() => {
  Platform.OS = originalOS;
});

describe("Pedir anticipo", () => {
  it("asks the portal's fields: what for, the project, which days and how much by concept", async () => {
    await open();

    expect(screen.getByLabelText("¿Para qué es?")).toBeTruthy();
    expect(screen.getByText("Proyecto o cliente · opcional")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Ninguno" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole("radio", { name: "Planta norte" })).toBeTruthy();
    expect(screen.getByText("¿Qué días?")).toBeTruthy();
    expect(screen.getByText("Tendrá 10 días hábiles después del último día para comprobarlo.")).toBeTruthy();
    expect(screen.getByText("Cuánto estima")).toBeTruthy();
    expect(screen.getByText("Total")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pedir anticipo de $0.00" })).toBeTruthy();
  });

  it("asks no project when the company has none in use", async () => {
    await open({ ...DATA, projects: [] });

    expect(screen.queryByText("Proyecto o cliente · opcional")).toBeNull();
  });

  it("adds concepts, puts the total on the button and asks for it after the face", async () => {
    await open();
    await fireEvent.changeText(screen.getByLabelText("¿Para qué es?"), "Feria industrial en León");
    await fireEvent.press(screen.getByRole("radio", { name: "Planta norte" }));
    await concept(0, "Hospedaje", "2500");
    await fireEvent.press(screen.getByRole("button", { name: "＋ Agregar concepto" }));
    await concept(1, "Alimentos", "2,000");

    await fireEvent.press(screen.getByRole("button", { name: "Pedir anticipo de $4,500.00" }));

    await waitFor(() => {
      expect(onAsked).toHaveBeenCalledWith("a-new");
    });
    expect(askAdvance).toHaveBeenCalledWith(SESSION, {
      reason: "Feria industrial en León",
      projectId: "p-1",
      startsOn: "2026-11-02",
      endsOn: "2026-11-02",
      lines: [
        { categoryId: "c-hotel", amount: "2500", overrunReason: "" },
        { categoryId: "c-food", amount: "2,000", overrunReason: "" },
      ],
    }, expect.any(Function));
  });

  // SwiftUI keeps the hour it was given: the day is the phone's own, read where the phone is (here a phone in Tokyo at 0:00).
  it("takes the days from today on, and the last one never before the first", async () => {
    await open();
    const first = within(screen.getByTestId("starts-on")).getByLabelText("día");
    expect(first.props.accessibilityHint).toBe("2026-11-02");

    mockPick.next = phoneDate(TOKYO, Date.UTC(2026, 10, 13, 15));
    await fireEvent.press(first);

    const last = within(screen.getByTestId("ends-on")).getByLabelText("día");
    expect(last.props.accessibilityHint).toBe("2026-11-14");
    mockPick.next = phoneDate(TOKYO, Date.UTC(2026, 10, 15, 15));
    await fireEvent.press(last);
    await fireEvent.changeText(screen.getByLabelText("¿Para qué es?"), "Feria industrial en León");
    await concept(0, "Alimentos", "100");
    await fireEvent.press(screen.getByRole("button", { name: "Pedir anticipo de $100.00" }));

    await waitFor(() => {
      expect(askAdvance).toHaveBeenCalled();
    });
    expect(jest.mocked(askAdvance).mock.calls[0]?.[1]).toMatchObject({ startsOn: "2026-11-14", endsOn: "2026-11-16" });
  });

  // Material gives the day at 0:00 UTC: a phone in México reads it as the evening before.
  it("opens Android's date dialog from each day, from today on, and takes the day it gave, not the one before", async () => {
    Platform.OS = "android";
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Del 2 nov" }));
    expect(screen.getByLabelText("android-day").props.accessibilityHint).toBe("2026-11-02");
    mockPick.next = phoneDate(MEXICO, Date.UTC(2026, 10, 20));
    await fireEvent.press(screen.getByLabelText("android-day"));

    expect(screen.queryByLabelText("android-day")).toBeNull();
    expect(screen.getByRole("button", { name: "al 20 nov" })).toBeTruthy();
  });

  it("asks why a concept goes past the policy before asking for it", async () => {
    await open();
    await fireEvent.changeText(screen.getByLabelText("¿Para qué es?"), "Feria industrial en León");
    await concept(0, "Hospedaje", "3000");

    expect(screen.getByText("Pasa de su política por $500.00")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Pedir anticipo de $3,000.00" }));
    expect(screen.getByText("Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó.")).toBeTruthy();
    expect(askAdvance).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText("¿Por qué se pasó?"), "Es temporada de feria");
    await fireEvent.press(screen.getByRole("button", { name: "Pedir anticipo de $3,000.00" }));

    await waitFor(() => {
      expect(askAdvance).toHaveBeenCalled();
    });
    expect(jest.mocked(askAdvance).mock.calls[0]?.[1].lines).toEqual([{ categoryId: "c-hotel", amount: "3000", overrunReason: "Es temporada de feria" }]);
  });

  it("says what is missing before asking for the face", async () => {
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Pedir anticipo de $0.00" }));

    expect(screen.getByText("Escriba al menos 5 letras.")).toBeTruthy();
    expect(screen.getByText("Elija la categoría de este concepto.")).toBeTruthy();
    expect(screen.getByText("Escriba un monto mayor a cero, en pesos, como 1500.50.")).toBeTruthy();
    expect(askAdvance).not.toHaveBeenCalled();
  });

  it("takes a concept off while there is more than one", async () => {
    await open();
    expect(screen.queryByRole("button", { name: "Quitar el concepto 1" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "＋ Agregar concepto" }));
    await concept(1, "Alimentos", "300");

    await fireEvent.press(screen.getByRole("button", { name: "Quitar el concepto 1" }));

    expect(screen.getByRole("button", { name: "Pedir anticipo de $300.00" })).toBeTruthy();
    expect(screen.queryByTestId("concept-1")).toBeNull();
  });

  it("says what the server refused under each concept by its place, and an open advance on the whole", async () => {
    jest.mocked(askAdvance).mockResolvedValue({
      kind: "refused",
      fields: {
        "lines.1.category_id": "Esa categoría ya no está disponible. Elija otra.",
        request: "Tiene un anticipo abierto: en aprobación, sin comprobar o por devolver. Resuélvalo antes de pedir otro.",
      },
    });
    await open();
    await fireEvent.changeText(screen.getByLabelText("¿Para qué es?"), "Feria industrial en León");
    await concept(0, "Alimentos", "100");
    await fireEvent.press(screen.getByRole("button", { name: "＋ Agregar concepto" }));
    await concept(1, "Alimentos", "200");

    await fireEvent.press(screen.getByRole("button", { name: "Pedir anticipo de $300.00" }));

    expect(await within(screen.getByTestId("concept-1")).findByText("Esa categoría ya no está disponible. Elija otra.")).toBeTruthy();
    expect(screen.getByText("Tiene un anticipo abierto: en aprobación, sin comprobar o por devolver. Resuélvalo antes de pedir otro.")).toBeTruthy();
    expect(onAsked).not.toHaveBeenCalled();
  });

  it("says nothing when the face is cancelled", async () => {
    jest.mocked(askAdvance).mockRejectedValue(new ApiError("cancelled", 0));
    await open();
    await fireEvent.changeText(screen.getByLabelText("¿Para qué es?"), "Feria industrial en León");
    await concept(0, "Alimentos", "100");

    await fireEvent.press(screen.getByRole("button", { name: "Pedir anticipo de $100.00" }));

    await waitFor(() => {
      expect(askAdvance).toHaveBeenCalled();
    });
    expect(onAsked).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Pedir anticipo de $100.00" }).props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("opens the advance in place of the sheet once asked", async () => {
    mockState.expenses = DATA;
    const client = new QueryClient();
    await render(
      <QueryClientProvider client={client}>
        <AdvanceRequestScreen />
      </QueryClientProvider>,
    );
    await fireEvent.changeText(screen.getByLabelText("¿Para qué es?"), "Feria industrial en León");
    await concept(0, "Alimentos", "100");

    await fireEvent.press(screen.getByRole("button", { name: "Pedir anticipo de $100.00" }));

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith({ pathname: "/expenses/[id]", params: { id: "a-new" } });
    });
  });
});
