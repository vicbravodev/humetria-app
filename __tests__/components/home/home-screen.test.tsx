import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { authenticateAsync } from "expo-local-authentication";
import { router } from "expo-router";

import HomeScreen from "../../../components/home/home-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError, apiFetch } from "../../../lib/api";
import { forgetDevice } from "../../../lib/auth";
import { syncExitReminder } from "../../../lib/exit-reminder";
import { syncGlances } from "../../../lib/glance";
import { useFlash } from "../../../lib/flash";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../../lib/api")>("../../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../../lib/auth");
jest.mock("../../../lib/exit-reminder", () => ({ syncExitReminder: jest.fn(() => Promise.resolve()) }));
jest.mock("../../../lib/glance", () => ({
  ...jest.requireActual<typeof import("../../../lib/glance")>("../../../lib/glance"),
  syncGlances: jest.fn(() => Promise.resolve()),
}));
jest.mock("../../../widgets/day-widget", () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock("../../../widgets/day-activity", () => ({ __esModule: true, default: { start: jest.fn(), getInstances: jest.fn(() => []) } }));

const mockedFetch = jest.mocked(apiFetch);
const NOW = Date.parse("2026-12-07T18:12:00Z");

const start = { type: "start", time: "09:02", at: "2026-12-07T15:02:00Z" };

function home(day: unknown, sections: unknown[] = []) {
  return {
    now: "2026-12-07T18:12:00Z",
    company: { slug: "alba", name: "Alba del Bajío" },
    person: { firstName: "Ximena", fullName: "Ximena Chávez" },
    day,
    sections,
  };
}

function day(marks: unknown[], next: string[]) {
  return { center: "Oficinas Querétaro", timezone: "America/Mexico_City", schedule: { start: "09:00", minutes: 480 }, marks, next };
}

async function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <HomeScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, "now").mockReturnValue(NOW);
  mockedFetch.mockResolvedValue(home(day([start], ["break_start", "end"])));
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" }, verifiedAt: null });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Inicio", () => {
  it("names the company at the top, and opens the account from the person's initials", async () => {
    await renderHome();

    expect(await screen.findByText("Alba del Bajío")).toBeTruthy();
    expect(screen.getByText("AB")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cuenta" }));

    expect(screen.getByText("XC")).toBeTruthy();
    expect(router.push).toHaveBeenCalledWith("/account");
  });

  it("greets the person in the center's time, with the date and the center", async () => {
    await renderHome();

    expect(await screen.findByText("Buenas tardes, Ximena")).toBeTruthy();
    expect(screen.getByText("Lunes 7 de diciembre · Oficinas Querétaro")).toBeTruthy();
    expect(mockedFetch).toHaveBeenCalledWith("/companies/alba/home", { sessionToken: "s-1" });
  });

  it("says what is happening and makes the probable next step the big button", async () => {
    await renderHome();

    expect(await screen.findByText("Está trabajando")).toBeTruthy();
    expect(screen.getByText("Entró a las 9:02")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Salir a comer" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/mark", params: { type: "break_start" } });
  });

  it("puts the reminder of a forgotten exit at the time of the day as it stands", async () => {
    await renderHome();

    await screen.findByText("Está trabajando");
    expect(syncExitReminder).toHaveBeenCalledWith(day([start], ["break_start", "end"]), new Date("2026-12-07T18:12:00Z"));
  });

  it("puts the day on the widget and the locked screen", async () => {
    await renderHome();

    await screen.findByText("Está trabajando");
    expect(syncGlances).toHaveBeenCalledWith({ state: "working", title: "Está trabajando", detail: "Entró a las 9:02", next: "Salir a comer", url: "humetria://", markUrl: "humetria://mark?type=break_start" });
  });

  it("keeps the other step small and just as reachable", async () => {
    await renderHome();

    await fireEvent.press(await screen.findByRole("button", { name: "Marcar salida" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/mark", params: { type: "end" } });
  });

  it("hides the hours until the person confirms it is them", async () => {
    jest.mocked(authenticateAsync).mockResolvedValue({ success: true });
    await renderHome();

    await screen.findByText("Está trabajando");
    expect(screen.queryByText("3 h 10 min")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Ver mis horas" }));

    expect(await screen.findByText("3 h 10 min")).toBeTruthy();
    expect(screen.getByText("de 8 h")).toBeTruthy();
    expect(authenticateAsync).toHaveBeenCalledWith({ promptMessage: "Confirme que es usted para ver sus horas" });
  });

  it("keeps them hidden when the confirmation is cancelled", async () => {
    jest.mocked(authenticateAsync).mockResolvedValue({ success: false, error: "user_cancel" });
    await renderHome();

    await fireEvent.press(await screen.findByRole("button", { name: "Ver mis horas" }));

    await waitFor(() => {
      expect(authenticateAsync).toHaveBeenCalled();
    });
    expect(screen.queryByText("3 h 10 min")).toBeNull();
  });

  it("shows the hours for 30 minutes after confirming, and not after", async () => {
    useSession.setState({ verifiedAt: NOW - 29 * 60_000 });
    await renderHome();
    expect(await screen.findByText("3 h 10 min")).toBeTruthy();
  });

  it("does not show them once 30 minutes have passed", async () => {
    useSession.setState({ verifiedAt: NOW - 30 * 60_000 });
    await renderHome();

    await screen.findByText("Está trabajando");
    expect(screen.queryByText("3 h 10 min")).toBeNull();
  });

  it("has no big button once the day is over: going back and the week stay small", async () => {
    const out = { type: "end", time: "18:04", at: "2026-12-08T00:04:00Z" };
    mockedFetch.mockResolvedValue(home(day([start, out], ["start"])));
    await renderHome();

    expect(await screen.findByText("Jornada terminada")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Regresé a trabajar" }));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/mark", params: { type: "start" } });
    await fireEvent.press(screen.getByRole("button", { name: "Ver mi semana" }));
    expect(router.push).toHaveBeenCalledWith("/week");
  });

  it("lists what waits for the person only when there is something the app opens", async () => {
    mockedFetch.mockResolvedValue(
      home(day([start], ["end"]), [
        { key: "vacations", label: "Mis vacaciones", description: "Tiene 12 días disponibles", pending: 0, externalUrl: null },
        { key: "payroll", label: "Nómina", description: "Recibos", pending: 0, externalUrl: null },
      ]),
    );
    await renderHome();

    expect(await screen.findByText("Lo que le espera")).toBeTruthy();
    expect(screen.queryByText("Nómina")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Mis vacaciones" }));
    expect(router.push).toHaveBeenCalledWith("/vacations");
  });

  it("says in what waits how many vacation days the person has", async () => {
    const vacations = { today: "2026-12-07", periods: [{ year: 2026, granted: 14, available: 12, enjoyBy: "2027-06-15", mayPrescribe: false }], advanced: 0, waiting: 0, requests: { data: [], page: 1, lastPage: 1, total: 0 }, types: [], holidays: [] };
    const body = home(day([start], ["end"]), [{ key: "vacations", label: "Mis vacaciones", description: "Sus días y solicitudes", pending: 0, externalUrl: null }]);
    mockedFetch.mockImplementation((path: string) => Promise.resolve(path.includes("/vacations") ? vacations : body));
    await renderHome();

    expect(await screen.findByText("Tiene 12 días disponibles")).toBeTruthy();
  });

  it("asks to sign the agreement before any marking, when it is pending", async () => {
    const punch = { now: "2026-12-07T18:12:00Z", center: "Oficinas Querétaro", timezone: "America/Mexico_City", mode: "onsite", marks: [], next: ["start"], qrTypes: [], zones: [], agreement: { version: 2, body: "Texto" } };
    const body = home(day([], ["start"]));
    mockedFetch.mockImplementation((path: string) => Promise.resolve(path.endsWith("/punch") ? punch : body));
    await renderHome();

    expect(await screen.findByText("Falta firmar su acuerdo")).toBeTruthy();
    expect(screen.getByText("Sin la firma no se puede marcar")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Marcar entrada" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Leer y firmar mi acuerdo" }));
    expect(router.push).toHaveBeenCalledWith("/agreement");
  });

  it("leaves out an empty panel", async () => {
    await renderHome();

    await screen.findByText("Está trabajando");
    expect(screen.queryByText("Lo que le espera")).toBeNull();
  });

  it("shows no marking card when the company does not keep attendance in the app", async () => {
    mockedFetch.mockResolvedValue(home(null));
    await renderHome();

    expect(await screen.findByText("Buenas tardes, Ximena")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ver mis horas" })).toBeNull();
  });

  it("offers to retry after an error", async () => {
    mockedFetch.mockRejectedValueOnce(new ApiError("too_many_requests", 429));
    await renderHome();

    expect(await screen.findByText("Espere un momento.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reintentar"));

    expect(await screen.findByText("Buenas tardes, Ximena")).toBeTruthy();
  });

  it("ends the local session when the server says it expired", async () => {
    mockedFetch.mockRejectedValue(new ApiError("session_expired", 401));
    await renderHome();

    await fireEvent.press(await screen.findByText("Volver a entrar"));

    await waitFor(() => {
      expect(useSession.getState().session).toBeNull();
    });
    expect(forgetDevice).not.toHaveBeenCalled();
  });

  it("also forgets the device key when it is no longer usable", async () => {
    mockedFetch.mockRejectedValue(new ApiError("key_unusable", 401));
    await renderHome();

    await fireEvent.press(await screen.findByText("Volver a entrar"));

    await waitFor(() => {
      expect(useSession.getState().session).toBeNull();
    });
    expect(forgetDevice).toHaveBeenCalled();
  });

  it("shows a notice left by a mark for 4 seconds", async () => {
    jest.useFakeTimers({ doNotFake: ["Date"] });
    useFlash.setState({ message: { title: "Canceló la verificación.", body: "No se registró ninguna marca." } });
    await renderHome();

    expect(await screen.findByText("Canceló la verificación.")).toBeTruthy();
    expect(screen.getByText("No se registró ninguna marca.")).toBeTruthy();
    await act(() => {
      jest.advanceTimersByTime(4_000);
    });

    expect(screen.queryByText("Canceló la verificación.")).toBeNull();
    expect(useFlash.getState().message).toBeNull();
    jest.useRealTimers();
  });
});
