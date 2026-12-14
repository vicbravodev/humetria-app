import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";

import CaptureScreen from "../../../components/expenses/capture-flow";
import { pickFromPhotos } from "../../../components/expenses/receipt-picker";
import { useSession } from "../../../hooks/use-session";
import { replaceLineReceipt } from "../../../lib/expense-advances";
import { attachPendingReceipt } from "../../../lib/expense-drafts";
import type { PickedReceipt } from "../../../lib/expenses";
import { ADVANCE_DETAIL, DRAFTS, EXPENSES, OPEN_ADVANCE } from "../../support/expenses";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-crypto", () => ({ randomUUID: () => "9F1C2B3A-0000-4000-8000-00000000AAAA" }));
jest.mock("expo-router", () => ({ router: { back: jest.fn() }, useLocalSearchParams: jest.fn() }));
const mockState: { expenses: unknown } = { expenses: undefined };
jest.mock("../../../hooks/use-expenses", () => ({ useExpenses: () => ({ data: mockState.expenses, error: null, refetch: () => undefined }) }));
jest.mock("../../../hooks/use-home", () => ({ useHome: () => ({ data: undefined }) }));
jest.mock("../../../lib/expense-drafts", () => ({
  ...jest.requireActual<typeof import("../../../lib/expense-drafts")>("../../../lib/expense-drafts"),
  attachPendingReceipt: jest.fn(),
}));
jest.mock("../../../lib/expense-advances", () => ({ replaceLineReceipt: jest.fn() }));
jest.mock("../../../components/expenses/receipt-picker", () => ({
  ...jest.requireActual<typeof import("../../../components/expenses/receipt-picker")>("../../../components/expenses/receipt-picker"),
  pickFromPhotos: jest.fn(),
}));
jest.mock("../../../components/camera/document-camera", () => {
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return { DocumentCamera: ({ extras }: { extras?: ReactNode }) => <View>{extras}</View> };
});
jest.mock("@expo/ui/swift-ui", () => ({ Host: () => null, DatePicker: () => null }));
jest.mock("@expo/ui/swift-ui/modifiers", () => ({ datePickerStyle: jest.fn(), labelsHidden: jest.fn(), environment: jest.fn() }));
jest.mock("@expo/ui/jetpack-compose", () => ({ Host: () => null, DatePickerDialog: () => null }));

const PHOTO: PickedReceipt = { uri: "file:///cache/fotos.jpg", name: "comprobante.jpg", kind: "photo", size: 1000, pixels: 1000, mimeType: "image/jpeg" };
const [KEPT] = DRAFTS;
if (KEPT === undefined) throw new Error("no draft");

const client = new QueryClient();

async function renderScreen() {
  await render(
    <QueryClientProvider client={client}>
      <CaptureScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  mockState.expenses = { ...EXPENSES, offline: false };
});

describe("expenses/capture", () => {
  it("asks which receipt a new expense has", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({});
    await renderScreen();

    expect(screen.getByRole("button", { name: "Sin comprobante por ahora" })).toBeTruthy();
  });

  it("adds the receipt to the expense it names, reads the list again and goes back", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ attach: "d-1" });
    jest.mocked(pickFromPhotos).mockResolvedValue(PHOTO);
    jest.mocked(attachPendingReceipt).mockResolvedValue({ kind: "saved", pending: { ...KEPT, id: "d-1" } });
    const invalidate = jest.spyOn(client, "invalidateQueries");
    await renderScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));
    await fireEvent.press(screen.getByRole("button", { name: "Elegir de Fotos" }));

    await waitFor(() => {
      expect(router.back).toHaveBeenCalled();
    });
    expect(attachPendingReceipt).toHaveBeenCalledWith(expect.objectContaining({ slug: "alba" }), "d-1", { invoice: null, receipt: PHOTO });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["expenses"] });
  });

  it("opens Fotos first when the list's menu said so", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ from: "photos" });
    jest.mocked(pickFromPhotos).mockResolvedValue(PHOTO);
    await renderScreen();

    expect(await screen.findByText("Elegida de Fotos")).toBeTruthy();
  });

  it("keeps the new expense in the advance it names, without asking", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ advance: OPEN_ADVANCE.id });
    mockState.expenses = { ...EXPENSES, openAdvances: [OPEN_ADVANCE], offline: false };
    await renderScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Sin comprobante por ahora" }));

    expect(screen.queryByText("¿Es del anticipo o para reembolso?")).toBeNull();
    expect(screen.getByRole("button", { name: "Guardar en el anticipo" })).toBeTruthy();
  });

  it("adds the receipt to an expense of an advance through the advance, and goes back with the list read again", async () => {
    const line = ADVANCE_DETAIL.lines[1];
    if (line === undefined) throw new Error("no line");
    jest.mocked(useLocalSearchParams).mockReturnValue({ attach: "l-2", request: OPEN_ADVANCE.id });
    jest.mocked(pickFromPhotos).mockResolvedValue(PHOTO);
    jest.mocked(replaceLineReceipt).mockResolvedValue({ kind: "saved", line });
    const invalidate = jest.spyOn(client, "invalidateQueries");
    await renderScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));
    await fireEvent.press(screen.getByRole("button", { name: "Elegir de Fotos" }));

    await waitFor(() => {
      expect(router.back).toHaveBeenCalled();
    });
    expect(replaceLineReceipt).toHaveBeenCalledWith(expect.objectContaining({ slug: "alba" }), OPEN_ADVANCE.id, "l-2", { invoice: null, receipt: PHOTO }, expect.any(Function));
    expect(attachPendingReceipt).not.toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["expenses"] });
  });

  it("says what the server refused of the receipt of an advance's expense, and stays", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ attach: "l-2", request: OPEN_ADVANCE.id });
    jest.mocked(pickFromPhotos).mockResolvedValue(PHOTO);
    jest.mocked(replaceLineReceipt).mockResolvedValue({ kind: "refused", fields: { receipt: "La foto no se lee. Tómela otra vez." } });
    await renderScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));
    await fireEvent.press(screen.getByRole("button", { name: "Elegir de Fotos" }));

    expect(await screen.findByText("La foto no se lee. Tómela otra vez.")).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
  });
});
