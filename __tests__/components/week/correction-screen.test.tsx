import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import CorrectionScreen from "../../../components/week/correction-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { fetchWeek, requestCorrection, type Week, type WeekDay, type WeekMark } from "../../../lib/week";
import type { NextMark } from "../../../types/worker";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
let mockLeave: { prevent: boolean; onLeave: (event: { data: { action: { type: string } } }) => void } | null = null;
const mockDispatch = jest.fn();
jest.mock("expo-router", () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: () => ({ start: "2026-11-30", date: "2026-12-01" }),
  useNavigation: () => ({ dispatch: mockDispatch }),
  usePreventRemove: (prevent: boolean, onLeave: (event: { data: { action: { type: string } } }) => void) => {
    mockLeave = { prevent, onLeave };
  },
}));
jest.mock("../../../lib/week", () => ({
  ...jest.requireActual<typeof import("../../../lib/week")>("../../../lib/week"),
  fetchWeek: jest.fn(),
  requestCorrection: jest.fn(),
}));
jest.mock("../../../lib/components/TimeField", () => {
  const { TextInput } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    TimeField: ({ label, value, onChange }: { label: string; value: string; onChange: (time: string) => void }) => (
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} />
    ),
    TimeWheel: ({ label, value }: { label: string; value: string }) => <TextInput accessibilityLabel={`rueda ${label}`} value={value} />,
  };
});

function mark(id: string, type: NextMark, time: string): WeekMark {
  return { id, type, time, clock: null, nextDay: false, corrected: false, offline: false, review: null, reviewNote: null };
}

function day(date: string, marks: WeekMark[]): WeekDay {
  return { date, marks, workedMinutes: 0, scheduledMinutes: 480, restDay: false, missingEnd: false, absence: null, required: true, uncovered: false };
}

const WEEK: Week = {
  week: { start: "2026-11-30", end: "2026-12-06" },
  status: "pending",
  answeredAt: null,
  disputeReason: null,
  resolution: null,
  digest: "d".repeat(64),
  blocked: null,
  days: [day("2026-11-30", []), day("2026-12-01", [mark("c", "start", "09:14"), mark("d", "end", "18:00")])],
  requests: [],
  summary: { ordinaryMinutes: 0, overtimeMinutes: 0 },
  mayConfirm: true,
  mayDispute: true,
  previous: "2026-11-23",
  next: null,
};

const REASON = "Llegué a las 9:00, el checador no leyó mi gafete.";

async function renderCorrection() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <CorrectionScreen />
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(fetchWeek).mockResolvedValue(WEEK);
  jest.mocked(requestCorrection).mockResolvedValue({ kind: "sent", week: WEEK });
});

describe("Corregir un día", () => {
  it("opens the day of the week with its marks as they were taken", async () => {
    await renderCorrection();

    expect(await screen.findByText("Corregir martes 1")).toBeTruthy();
    expect(fetchWeek).toHaveBeenCalledWith("alba", "s-1", "2026-11-30");
    expect(screen.getByLabelText("Entrada").props.value).toBe("09:14");
    expect(screen.getByLabelText("Salida").props.value).toBe("18:00");
    expect(screen.getByRole("button", { name: "Enviar a RH" })).toBeDisabled();
  });

  it("sends the hour changed with the reason, signed, and goes back to the week", async () => {
    const client = await renderCorrection();
    await fireEvent.changeText(await screen.findByLabelText("Entrada"), "09:00");

    expect(screen.getByText("Así quedaría su día: 9:00 a 18:00")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Motivo"), REASON);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar a RH" }));

    expect(requestCorrection).toHaveBeenCalledWith("alba", "s-1", {
      changes: [{ markId: "c", type: "start", proposedAt: "2026-12-01 09:00" }],
      reason: REASON,
      start: "2026-11-30",
    });
    expect(client.getQueryData(["week", "alba", "s-1", "2026-11-30"])).toEqual(WEEK);
    expect(router.back).toHaveBeenCalled();
  });

  it("adds the lunch the day lacks at a proposed hour and puts the wheel on it", async () => {
    await renderCorrection();
    await fireEvent.press(await screen.findByRole("button", { name: "Agregar comida" }));

    expect(screen.queryByRole("button", { name: "Agregar comida" })).toBeNull();
    expect(screen.queryByText(/Escriba la hora/)).toBeNull();
    expect(screen.getByLabelText("Salida a comer").props.value).toBe("14:00");
    expect(screen.getByLabelText("Regreso de comer").props.value).toBe("15:00");
    expect(screen.getByLabelText("rueda Salida a comer")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Motivo"), REASON);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar a RH" }));

    expect(requestCorrection).toHaveBeenCalledWith("alba", "s-1", expect.objectContaining({
      changes: [
        { markId: null, type: "break_start", proposedAt: "2026-12-01 14:00" },
        { markId: null, type: "break_end", proposedAt: "2026-12-01 15:00" },
      ],
    }));
  });

  it("does not send hours out of order", async () => {
    await renderCorrection();
    await fireEvent.changeText(await screen.findByLabelText("Salida"), "08:00");
    await fireEvent.changeText(screen.getByLabelText("Motivo"), REASON);

    expect(screen.getByText(/La entrada \(9:14\) queda después de la salida/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enviar a RH" })).toBeDisabled();
  });

  it("asks for a reason of at least 10 letters", async () => {
    await renderCorrection();
    await fireEvent.changeText(await screen.findByLabelText("Entrada"), "09:00");
    await fireEvent.changeText(screen.getByLabelText("Motivo"), "olvidé");

    expect(screen.getByText("Escriba al menos 10 letras.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enviar a RH" })).toBeDisabled();
  });

  it("says why RH's rules refused the request and stays", async () => {
    jest.mocked(requestCorrection).mockResolvedValue({ kind: "refused", reason: "too_many_pending" });
    await renderCorrection();
    await fireEvent.changeText(await screen.findByLabelText("Entrada"), "09:00");
    await fireEvent.changeText(screen.getByLabelText("Motivo"), REASON);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar a RH" }));

    expect(await screen.findByText("Ya tiene 10 correcciones sin respuesta. Espere a que RH las revise.")).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
  });

  it("says when the request could not reach RH", async () => {
    jest.mocked(requestCorrection).mockRejectedValue(new ApiError("network_error", 0));
    await renderCorrection();
    await fireEvent.changeText(await screen.findByLabelText("Entrada"), "09:00");
    await fireEvent.changeText(screen.getByLabelText("Motivo"), REASON);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar a RH" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enviar a RH" })).toBeEnabled();
  });

  it("closes without sending", async () => {
    await renderCorrection();
    await fireEvent.press(await screen.findByRole("button", { name: "Cancelar" }));

    expect(router.back).toHaveBeenCalled();
    expect(mockLeave?.prevent).toBe(false);
    expect(requestCorrection).not.toHaveBeenCalled();
  });

  it("opens a day that forgot its exit with the exit proposed from its hours", async () => {
    jest.mocked(fetchWeek).mockResolvedValue({ ...WEEK, days: [{ ...day("2026-12-01", [mark("c", "start", "09:14")]), missingEnd: true }] });
    await renderCorrection();

    expect((await screen.findByLabelText("Salida")).props.value).toBe("17:14");
    expect(screen.getByText("Así quedaría su día: 9:14 a 17:14")).toBeTruthy();
  });

  it("asks before throwing away what was written, and keeps it if the person stays", async () => {
    await renderCorrection();
    await fireEvent.changeText(await screen.findByLabelText("Entrada"), "09:00");
    expect(mockLeave?.prevent).toBe(true);

    await act(() => {
      mockLeave?.onLeave({ data: { action: { type: "GO_BACK" } } });
    });
    expect(screen.getByText("¿Descartar la corrección?")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Seguir corrigiendo" }));
    expect(screen.queryByText("¿Descartar la corrección?")).toBeNull();
    expect(screen.getByLabelText("Entrada").props.value).toBe("09:00");

    await act(() => {
      mockLeave?.onLeave({ data: { action: { type: "GO_BACK" } } });
    });
    await fireEvent.press(screen.getByRole("button", { name: "Descartar" }));
    // The guard is lifted before the close runs again, so it does not ask a second time.
    expect(mockLeave?.prevent).toBe(false);
    expect(mockDispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
    expect(screen.queryByText("¿Descartar la corrección?")).toBeNull();
  });
});
