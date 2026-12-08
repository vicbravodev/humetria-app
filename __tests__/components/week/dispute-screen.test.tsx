import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import DisputeScreen from "../../../components/week/dispute-screen";
import { useSession } from "../../../hooks/use-session";
import { answerWeek, fetchWeek, type Week } from "../../../lib/week";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn() }, useLocalSearchParams: () => ({ start: "2026-11-30" }) }));
jest.mock("../../../lib/week", () => ({
  ...jest.requireActual<typeof import("../../../lib/week")>("../../../lib/week"),
  fetchWeek: jest.fn(),
  answerWeek: jest.fn(),
}));

const WEEK: Week = {
  week: { start: "2026-11-30", end: "2026-12-06" },
  status: "pending",
  answeredAt: null,
  disputeReason: null,
  resolution: null,
  digest: "d".repeat(64),
  blocked: null,
  days: [],
  requests: [],
  summary: { ordinaryMinutes: 2400, overtimeMinutes: 0 },
  mayConfirm: true,
  mayDispute: true,
  previous: "2026-11-23",
  next: null,
};
const DISPUTED: Week = { ...WEEK, status: "disputed", mayConfirm: false, mayDispute: false };
const REASON = "El jueves trabajé hasta las 20:00 y no aparece.";

async function renderDispute() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <DisputeScreen />
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(fetchWeek).mockResolvedValue(WEEK);
  jest.mocked(answerWeek).mockResolvedValue({ kind: "answered", week: DISPUTED });
});

describe("No estoy de acuerdo", () => {
  it("asks why for the week read, and sends it signed", async () => {
    const client = await renderDispute();

    expect(await screen.findByText("30 nov a 6 dic")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enviar a RH" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Motivo"), REASON);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar a RH" }));

    expect(answerWeek).toHaveBeenCalledWith("alba", "s-1", WEEK, { answer: "dispute", reason: REASON });
    expect(client.getQueryData(["week", "alba", "s-1", "2026-11-30"])).toEqual(DISPUTED);
    expect(router.back).toHaveBeenCalled();
  });

  it("says when the week changed while it was read, and stays with the week as it is now", async () => {
    jest.mocked(answerWeek).mockResolvedValue({ kind: "refused", reason: "week_changed", week: { ...WEEK, digest: "e".repeat(64) } });
    await renderDispute();
    await fireEvent.changeText(await screen.findByLabelText("Motivo"), REASON);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar a RH" }));

    expect(await screen.findByText("Su semana cambió mientras la leía. Revísela de nuevo antes de confirmar.")).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
  });

  it("asks for a reason of at least 10 letters", async () => {
    await renderDispute();
    await fireEvent.changeText(await screen.findByLabelText("Motivo"), "no");

    expect(screen.getByText("Escriba al menos 10 letras.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enviar a RH" })).toBeDisabled();
  });
});
