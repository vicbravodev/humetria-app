import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import WeekScreen from "../../../components/week/week-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { answerWeek, fetchWeek, type Week, type WeekDay, type WeekMark } from "../../../lib/week";
import type { NextMark } from "../../../types/worker";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../../lib/home", () => ({
  fetchHome: jest.fn(() =>
    Promise.resolve({
      now: "2026-12-07T15:00:00Z",
      company: { name: "Alba del Bajío", initials: "AB", logo: null, logoDark: null, colors: null },
      person: { firstName: "Ximena", fullName: "Ximena Chávez" },
      day: null,
      sections: [{ key: "vacations", label: "Mis vacaciones", description: "Tiene 12 días disponibles", pending: 0, externalUrl: null }],
    }),
  ),
}));
jest.mock("../../../lib/week", () => ({
  ...jest.requireActual<typeof import("../../../lib/week")>("../../../lib/week"),
  fetchWeek: jest.fn(),
  answerWeek: jest.fn(),
}));

function mark(id: string, type: NextMark, time: string): WeekMark {
  return { id, type, time, clock: null, nextDay: false, corrected: false, offline: false, review: null, reviewNote: null };
}

function day(date: string, marks: WeekMark[], worked: number, extra: Partial<WeekDay> = {}): WeekDay {
  return { date, marks, workedMinutes: worked, scheduledMinutes: 480, restDay: false, missingEnd: false, absence: null, required: true, uncovered: false, ...extra };
}

const WEEK: Week = {
  week: { start: "2026-11-30", end: "2026-12-06" },
  status: "pending",
  answeredAt: null,
  disputeReason: null,
  resolution: null,
  digest: "d".repeat(64),
  blocked: null,
  days: [
    day("2026-11-30", [mark("a", "start", "09:00"), mark("b", "end", "18:02")], 482),
    day("2026-12-01", [mark("c", "start", "09:14"), mark("d", "end", "18:00")], 466),
    day("2026-12-05", [], 0, { restDay: true, required: false }),
  ],
  requests: [],
  summary: { ordinaryMinutes: 948, overtimeMinutes: 0 },
  mayConfirm: true,
  mayDispute: true,
  previous: "2026-11-23",
  next: null,
};

async function renderWeek() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <WeekScreen />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  jest.useRealTimers();
});

beforeEach(() => {
  jest.clearAllMocks();
  // The Monday after the week of the tests: it is «la semana pasada».
  jest.useFakeTimers({ now: new Date("2026-12-07T16:00:00Z"), advanceTimers: true });
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(fetchWeek).mockResolvedValue(WEEK);
  jest.mocked(answerWeek).mockResolvedValue({ kind: "answered", week: { ...WEEK, status: "confirmed", answeredAt: "2026-12-07T15:05:00Z", mayConfirm: false } });
});

describe("Mi semana", () => {
  it("leaves the company's logo to Hoy and Cuenta: the title alone on top", async () => {
    await renderWeek();

    expect(await screen.findByText("Semana")).toBeTruthy();
    expect(screen.queryByText("Alba del Bajío")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cuenta" })).toBeNull();
  });

  it("shows the last week that ended, saying it waits for an answer, with its total big against what was agreed", async () => {
    await renderWeek();

    expect(await screen.findByText("30 nov al 6 dic")).toBeTruthy();
    expect(fetchWeek).toHaveBeenCalledWith("alba", "s-1", null);
    expect(screen.getByText("Semana pasada · por confirmar")).toBeTruthy();
    expect(screen.getByText("15:48")).toBeTruthy();
    expect(screen.getByText("de 24 h · toque un día para corregirlo")).toBeTruthy();
    expect(screen.getByText("faltan 8:12")).toBeTruthy();
  });

  it("puts each mark in its column, as the time card reads, with the day's total", async () => {
    jest.mocked(fetchWeek).mockResolvedValue({
      ...WEEK,
      days: [
        day("2026-11-30", [mark("a", "start", "09:00"), mark("b", "break_start", "14:00"), mark("c", "break_end", "15:00"), mark("d", "end", "18:02")], 482),
        day("2026-12-01", [mark("e", "start", "09:14"), mark("f", "end", "16:00")], 406),
        day("2026-12-05", [], 0, { restDay: true, required: false }),
        day("2026-12-06", [], 0, { restDay: true, required: false }),
      ],
    });
    await renderWeek();

    expect(await screen.findByRole("button", { name: "lun 30, entrada 9:00, comida 14:00, regreso 15:00, salida 18:02, total 8:02, 2 min extra" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "mar 1, entrada 9:14, sin comida, sin regreso, salida 16:00, total 6:46" })).toBeTruthy();
    expect(screen.getByLabelText("sáb–dom, Descanso")).toBeTruthy();
    // The extra in its own capsule, apart from the day.
    expect(screen.getAllByTestId("extra")).toHaveLength(1);
    expect(screen.getByText("+0:02")).toBeTruthy();
  });

  it("counts today's open stretch up to now, in the day and in the week's total", async () => {
    jest.useFakeTimers({ now: new Date("2026-12-08T19:12:00Z"), advanceTimers: true });
    jest.mocked(fetchWeek).mockResolvedValue({
      ...WEEK,
      week: { start: "2026-12-07", end: "2026-12-13" },
      status: "open",
      days: [day("2026-12-08", [mark("a", "start", "12:07")], 0)],
      summary: { ordinaryMinutes: 0, overtimeMinutes: 0 },
      mayConfirm: false,
      mayDispute: false,
    });
    await renderWeek();

    expect(await screen.findByText("Esta semana · en curso")).toBeTruthy();
    expect(screen.getAllByText("1:05")).toHaveLength(2);
  });

  it("keeps today's second entry: the exit waits and the marks between are said under the row", async () => {
    jest.useFakeTimers({ now: new Date("2026-12-08T21:12:00Z"), advanceTimers: true });
    jest.mocked(fetchWeek).mockResolvedValue({
      ...WEEK,
      week: { start: "2026-12-07", end: "2026-12-13" },
      status: "open",
      days: [day("2026-12-08", [mark("a", "start", "09:00"), mark("b", "end", "12:00"), mark("c", "start", "14:06")], 180)],
      summary: { ordinaryMinutes: 180, overtimeMinutes: 0 },
      mayConfirm: false,
      mayDispute: false,
    });
    await renderWeek();

    expect(await screen.findByText("Salió 12:00 · volvió 14:06")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^mar 8, entrada 9:00, salió 12:00 · volvió 14:06, total/ })).toBeTruthy();
  });

  it("opens vacations from the week, with the days left", async () => {
    await renderWeek();

    await fireEvent.press(await screen.findByRole("button", { name: "Vacaciones" }));

    expect(router.push).toHaveBeenCalledWith("/vacations");
  });

  it("goes to the week before, and back to the next", async () => {
    await renderWeek();

    await fireEvent.press(await screen.findByRole("button", { name: "Semana anterior" }));
    expect(fetchWeek).toHaveBeenLastCalledWith("alba", "s-1", "2026-11-23");
    expect(screen.queryByRole("button", { name: "Semana siguiente" })).toBeNull();
  });

  it("opens on this week when the one that ended has no marks, even if it asks to be confirmed", async () => {
    jest.mocked(fetchWeek).mockImplementation((_slug, _token, start) => Promise.resolve(start === null
      ? { ...WEEK, days: [], mayConfirm: true, mayDispute: true, next: "2026-12-07" }
      : { ...WEEK, week: { start: "2026-12-07", end: "2026-12-13" }, status: "open", mayConfirm: false, mayDispute: false }));
    await renderWeek();

    await waitFor(() => {
      expect(fetchWeek).toHaveBeenLastCalledWith("alba", "s-1", "2026-12-07");
    });
  });

  it("opens a day to correct it", async () => {
    await renderWeek();

    await fireEvent.press(await screen.findByRole("button", { name: "mar 1, entrada 9:14, sin comida, sin regreso, salida 18:00, total 7:46" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/correction", params: { start: "2026-11-30", date: "2026-12-01" } });
  });

  it("confirms the week with the phone and says when", async () => {
    const confirmed: Week = { ...WEEK, status: "confirmed", answeredAt: "2026-12-07T15:05:00Z", mayConfirm: false };
    jest.mocked(answerWeek).mockImplementation(() => {
      jest.mocked(fetchWeek).mockResolvedValue(confirmed);
      return Promise.resolve({ kind: "answered", week: confirmed });
    });
    await renderWeek();

    await fireEvent.press(await screen.findByRole("button", { name: "Confirmar semana" }));

    expect(await screen.findByText("Semana pasada · confirmada")).toBeTruthy();
    expect(answerWeek).toHaveBeenCalledWith("alba", "s-1", WEEK, { answer: "confirm" });
    expect(screen.getByText("La confirmó el lunes 7 de diciembre a las 9:05.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirmar semana" })).toBeNull();
  });

  it("shows the week again when it changed while the person read it", async () => {
    const changed = { ...WEEK, summary: { ordinaryMinutes: 960, overtimeMinutes: 0 } };
    jest.mocked(answerWeek).mockImplementation(() => {
      jest.mocked(fetchWeek).mockResolvedValue(changed);
      return Promise.resolve({ kind: "refused", reason: "week_changed", week: changed });
    });
    await renderWeek();

    await fireEvent.press(await screen.findByRole("button", { name: "Confirmar semana" }));

    expect(await screen.findByText("Su semana cambió mientras la leía. Revísela de nuevo antes de confirmar.")).toBeTruthy();
    expect(screen.getByText("16:00")).toBeTruthy();
  });

  it("says so when the person cancels the finger or the face", async () => {
    jest.mocked(answerWeek).mockRejectedValue(new ApiError("cancelled", 0));
    await renderWeek();

    await fireEvent.press(await screen.findByRole("button", { name: "Confirmar semana" }));

    expect(await screen.findByText("No se confirmó su huella o su rostro. Intente de nuevo.")).toBeTruthy();
  });

  it("explains why it cannot be confirmed yet", async () => {
    jest.mocked(fetchWeek).mockResolvedValue({ ...WEEK, mayConfirm: false, blocked: "day_open", days: [...WEEK.days, day("2026-12-04", [mark("g", "start", "09:05")], 295, { missingEnd: true })] });
    await renderWeek();

    // The right step is fixed over the tabs: the day that blocks the week, by its name.
    expect(await screen.findByText("El viernes 4 no tiene salida: corríjalo para poder confirmar.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Corregir viernes 4" }));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/correction", params: { start: "2026-11-30", date: "2026-12-04" } });
    expect(screen.queryByRole("button", { name: "Confirmar semana" })).toBeNull();
  });

  it("opens the disagreement", async () => {
    await renderWeek();

    await fireEvent.press(await screen.findByRole("button", { name: "Desacuerdo" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/dispute", params: { start: "2026-11-30" } });
  });

  it("lists the corrections asked with RH's answer", async () => {
    jest.mocked(fetchWeek).mockResolvedValue({
      ...WEEK,
      requests: [
        { id: "r1", markId: "c", type: "start", day: "2026-12-01", date: "2026-12-01", time: "09:00", previous: "09:14", status: "pending", superseded: false, note: null },
        { id: "r2", markId: null, type: "end", day: "2026-11-30", date: "2026-11-30", time: "18:30", previous: null, status: "rejected", superseded: false, note: "El acceso marca 18:02." },
      ],
    });
    await renderWeek();

    expect(await screen.findByText("Sus correcciones")).toBeTruthy();
    expect(screen.getByText("Entrada del mar 1: 9:14 → 9:00")).toBeTruthy();
    expect(screen.getByText("Pendiente")).toBeTruthy();
    expect(screen.getByText("Corrección pedida")).toBeTruthy();
    expect(screen.getByText("Salida del lun 30: 18:30")).toBeTruthy();
    expect(screen.getByText("Rechazada")).toBeTruthy();
    expect(screen.getByText("El acceso marca 18:02.")).toBeTruthy();
  });

  it("says the week is still going while it has not ended", async () => {
    jest.mocked(fetchWeek).mockResolvedValue({ ...WEEK, status: "open", mayConfirm: false, mayDispute: false });
    await renderWeek();

    expect(await screen.findByText("Semana pasada · en curso")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Desacuerdo" })).toBeNull();
  });
});
