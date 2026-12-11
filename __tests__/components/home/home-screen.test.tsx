import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { authenticateAsync } from "expo-local-authentication";
import { router } from "expo-router";

import HomeScreen from "../../../components/home/home-screen";
import { useOffline } from "../../../hooks/use-offline";
import { useMarkFlags } from "../../../hooks/use-mark-flags";
import { useSession } from "../../../hooks/use-session";
import { ApiError, apiFetch } from "../../../lib/api";
import { forgetDevice } from "../../../lib/auth";
import { isRecord } from "../../../lib/guards";
import { syncGlances } from "../../../lib/glance";
import { syncReminders } from "../../../lib/reminders";
import { useFlash } from "../../../lib/flash";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-local-authentication", () => ({
  authenticateAsync: jest.fn(),
  supportedAuthenticationTypesAsync: jest.fn(() => Promise.resolve([2])),
  isEnrolledAsync: jest.fn(() => Promise.resolve(true)),
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
}));
// The native menu of «…», as plain buttons: its items are what is tested here.
jest.mock("@expo/ui/swift-ui", () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Host: View,
    Image: () => null,
    Menu: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => (
      <Pressable accessibilityRole="menuitem" onPress={onPress}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useFocusEffect: jest.fn() }));
jest.mock("../../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../../lib/api")>("../../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../../lib/auth");
jest.mock("../../../lib/reminders", () => ({
  ...jest.requireActual<typeof import("../../../lib/reminders")>("../../../lib/reminders"),
  syncReminders: jest.fn(() => Promise.resolve()),
}));
jest.mock("../../../lib/glance", () => ({
  ...jest.requireActual<typeof import("../../../lib/glance")>("../../../lib/glance"),
  syncGlances: jest.fn(() => Promise.resolve()),
}));
jest.mock("../../../widgets/day-widget", () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock("../../../widgets/day-activity", () => ({ __esModule: true, default: { start: jest.fn(), getInstances: jest.fn(() => []) } }));

const mockedFetch = jest.mocked(apiFetch);
const NOW = Date.parse("2026-12-07T18:12:00Z");

const start = { type: "start", time: "09:02", at: "2026-12-07T15:02:00Z", evidence: { qr: true, zone: true, key: true } };

function home(day: unknown, sections: unknown[] = []) {
  return {
    now: "2026-12-07T18:12:00Z",
    company: { slug: "alba", name: "Alba del Bajío", initials: "AB", logo: null, logoDark: null, colors: null },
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
  useOffline.setState({ slug: "alba", marks: [], context: null, tickets: 0 });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Hoy", () => {
  it("puts the company on the band, with the day and the center, and no greeting", async () => {
    await renderHome();

    expect(await screen.findByText("Alba del Bajío")).toBeTruthy();
    expect(screen.getByText("AB")).toBeTruthy();
    expect(screen.getByText("Lunes 7 dic\nOficinas Querétaro")).toBeTruthy();
    expect(screen.queryByText("Buenas tardes, Ximena")).toBeNull();
    expect(mockedFetch).toHaveBeenCalledWith("/companies/alba/home", { sessionToken: "s-1" });
  });

  it("shows the company's logo on its chip when it has one", async () => {
    mockedFetch.mockResolvedValue({ ...home(day([start], ["break_start", "end"])), company: { slug: "alba", name: "Alba del Bajío", initials: "AB", logo: { url: "https://humetria.test/alba.png", width: 120, height: 32 }, logoDark: null, colors: null } });
    await renderHome();

    expect(await screen.findByLabelText("Alba del Bajío")).toBeTruthy();
    expect(screen.queryByText("AB")).toBeNull();
  });

  it("says what is happening on the band and makes the probable next step the big button", async () => {
    await renderHome();

    expect(await screen.findByText("Trabajando desde las 9:02")).toBeTruthy();
    // With the hours hidden, the button does not say them either.
    expect(screen.queryByText("Lleva 3 h 10 min")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Salir a comer" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/mark", params: { type: "break_start" } });
  });

  it("leaves room under the content for the step at the bottom as tall as it is, so it never covers a note (large text)", async () => {
    await renderHome();
    await screen.findByText("Marcas de hoy");

    await fireEvent(screen.getByTestId("home-dock"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 150 } } });

    const scroll = screen.getByTestId("home-scroll");
    const style: unknown = scroll.props.contentContainerStyle;
    const room = isRecord(style) ? style["paddingBottom"] : null;
    expect(typeof room === "number" ? room : 0).toBeGreaterThanOrEqual(150 + 12 + 16);
  });

  it("puts the hours of the card on one line, never «14:2» over «9» (XXL text)", async () => {
    await renderHome();
    await screen.findByText("Marcas de hoy");

    for (const time of screen.getAllByTestId("card-time")) {
      expect(time.props.numberOfLines).toBe(1);
      expect(time.props.adjustsFontSizeToFit).toBe(true);
    }
  });

  it("keeps the other step in «…» beside the big button, with the correction", async () => {
    await renderHome();

    expect(await screen.findByLabelText("Más marcas")).toBeTruthy();
    expect(screen.getByText("Pedir una corrección")).toBeTruthy();
    await fireEvent.press(screen.getByText("Marcar salida"));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/mark", params: { type: "end" } });
  });

  it("puts the reminders to mark from the day as it stands and the next days", async () => {
    mockedFetch.mockImplementation((path: string) =>
      Promise.resolve(
        path.endsWith("/schedule")
          ? { timezone: "America/Mexico_City", days: [{ date: "2026-12-08", off: null, schedule: { startsAt: "2026-12-08T15:00:00Z", endsAt: "2026-12-08T23:00:00Z" } }] }
          : home(day([start], ["break_start", "end"])),
      ),
    );
    await renderHome();

    await screen.findByText("Trabajando desde las 9:02");
    await waitFor(() => {
      expect(jest.mocked(syncReminders).mock.calls.at(-1)?.[0].map((item) => item.id)).toEqual([
        "reminder:exit_soon:2026-12-07",
        "reminder:exit_missed:2026-12-07",
        "reminder:entry:2026-12-08",
        "reminder:exit_soon:2026-12-08",
      ]);
    });
  });

  it("leaves the reminders as they are when the next days fail to load for another reason", async () => {
    mockedFetch.mockImplementation((path: string) =>
      path.endsWith("/schedule") ? Promise.reject(new ApiError("server_error", 503)) : Promise.resolve(home(day([start], ["break_start", "end"]))),
    );
    await renderHome();

    await screen.findByText("Trabajando desde las 9:02");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(syncReminders).not.toHaveBeenCalled();
  });

  it("reads the day again before the reminders when a mark kept in the phone was just delivered", async () => {
    mockedFetch.mockImplementation((path: string) =>
      path.endsWith("/schedule") ? Promise.reject(new ApiError("not_found", 404)) : Promise.resolve(home(day([start], ["break_start", "end"]))),
    );
    useOffline.setState({
      marks: [{ schema: 1, seq: 1, employeeId: "e-1", createdAt: Date.parse("2026-12-07T18:10:00Z"), item: { seq: 1, type: "end", ticket: "t", center_id: "c", declared_at: 1_796_666_600, agreement_version: 1, signer: "app_key", device_key_id: "k", signature: "s" }, state: "queued", reason: null }],
    });
    await renderHome();
    await screen.findByText("Trabajando desde las 9:02");
    await waitFor(() => {
      expect(syncReminders).toHaveBeenCalled();
    });
    const homeReads = () => mockedFetch.mock.calls.filter(([path]) => path.endsWith("/home")).length;
    const before = homeReads();
    const syncs = jest.mocked(syncReminders).mock.calls.length;

    await act(async () => {
      useOffline.setState({ marks: [] });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(homeReads()).toBe(before + 1);
    });
    expect(jest.mocked(syncReminders).mock.calls.length).toBe(syncs);
  });

  it("puts today's reminders from the marks alone when the server does not give the next days yet", async () => {
    mockedFetch.mockImplementation((path: string) =>
      path.endsWith("/schedule") ? Promise.reject(new ApiError("not_found", 404)) : Promise.resolve(home(day([start], ["break_start", "end"]))),
    );
    await renderHome();

    await screen.findByText("Trabajando desde las 9:02");
    await waitFor(() => {
      expect(jest.mocked(syncReminders).mock.calls.at(-1)?.[0].map((item) => item.id)).toEqual(["reminder:exit_soon:2026-12-07", "reminder:exit_missed:2026-12-07"]);
    });
  });

  it("puts the day on the widget and the locked screen", async () => {
    await renderHome();

    await screen.findByText("Trabajando desde las 9:02");
    expect(syncGlances).toHaveBeenCalledWith(
      expect.objectContaining({ state: "working", title: "Está trabajando", next: "Salir a comer", url: "humetria://", company: "Alba del Bajío", initials: "AB" }),
    );
  });

  it("hides the hours until the person confirms it is them", async () => {
    jest.mocked(authenticateAsync).mockResolvedValue({ success: true });
    await renderHome();

    await screen.findByText("Trabajando desde las 9:02");
    expect(screen.queryByLabelText("3:10")).toBeNull();
    // The agreed schedule stays, empty, without the exit time (Victor, 2026-12-09: «Mantener la barra del horario»).
    expect(screen.getByText("Su horario de hoy")).toBeTruthy();
    expect(screen.queryByText(/^Sale a las/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Ver mis horas" }));

    expect(await screen.findByLabelText("3:10")).toBeTruthy();
    expect(screen.getByText("trabajadas de 8 h")).toBeTruthy();
    expect(screen.getByLabelText("3 h 10 min trabajadas")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Salir a comer. Lleva 3 h 10 min" })).toBeTruthy();
    expect(authenticateAsync).toHaveBeenCalledWith({ promptMessage: "Confirme que es usted para ver sus horas" });
  });

  it("keeps them hidden when the confirmation is cancelled", async () => {
    jest.mocked(authenticateAsync).mockResolvedValue({ success: false, error: "user_cancel" });
    await renderHome();

    await fireEvent.press(await screen.findByRole("button", { name: "Ver mis horas" }));

    await waitFor(() => {
      expect(authenticateAsync).toHaveBeenCalled();
    });
    expect(screen.queryByLabelText("3:10")).toBeNull();
  });

  it("shows the hours for 30 minutes after confirming, and not after", async () => {
    useSession.setState({ verifiedAt: NOW - 29 * 60_000 });
    await renderHome();
    expect(await screen.findByLabelText("3:10")).toBeTruthy();
  });

  it("does not show them once 30 minutes have passed", async () => {
    useSession.setState({ verifiedAt: NOW - 30 * 60_000 });
    await renderHome();

    await screen.findByText("Trabajando desde las 9:02");
    expect(screen.queryByLabelText("3:10")).toBeNull();
  });

  it("draws the lunch on the arch as a pause after the hours worked", async () => {
    useSession.setState({ verifiedAt: NOW });
    const lunch = { type: "break_start", time: "11:30", at: "2026-12-07T17:30:00Z" };
    mockedFetch.mockResolvedValue(home(day([start, lunch], ["break_end", "end"])));
    await renderHome();

    expect(await screen.findByText("En la comida desde las 11:30")).toBeTruthy();
    expect(screen.getByTestId("arc-pause")).toBeTruthy();
  });

  it("has no pause on the arch while working", async () => {
    useSession.setState({ verifiedAt: NOW });
    await renderHome();

    await screen.findByLabelText("3:10");
    expect(screen.queryByTestId("arc-pause")).toBeNull();
  });

  it("lists the marks of the day with what proved each, the next step and what is left", async () => {
    await renderHome();

    expect(await screen.findByText("Marcas de hoy")).toBeTruthy();
    expect(screen.getByText("9:02")).toBeTruthy();
    expect(await screen.findByLabelText("Entrada, 9:02, con el QR, con Face ID, en zona")).toBeTruthy();
    expect(screen.getByLabelText("Comida, sigue")).toBeTruthy();
    expect(screen.getByLabelText("Regreso, por venir")).toBeTruthy();
    expect(screen.getByText("Comida")).toBeTruthy();
    expect(screen.getByText("Regreso")).toBeTruthy();
    expect(screen.getByText("Salida")).toBeTruthy();
  });

  it("before the entry shows today's schedule even with the hours hidden, without the week's hours", async () => {
    mockedFetch.mockResolvedValue(home(day([], ["start"])));
    await renderHome();

    expect(await screen.findByText("Entrada a las 9:00")).toBeTruthy();
    expect(screen.getByText("Su horario de hoy")).toBeTruthy();
    expect(screen.queryByText("Esta semana")).toBeNull();
  });

  it("puts a mark kept without signal in the timeline, to be sent, and says so on the band", async () => {
    mockedFetch.mockResolvedValue(home(day([], ["start"])));
    useOffline.setState({
      marks: [{ schema: 1, seq: 1, employeeId: "e-1", createdAt: Date.parse("2026-12-07T15:02:00Z"), item: { seq: 1, type: "start", ticket: "t", center_id: "c", declared_at: 1_796_655_720, agreement_version: 1, signer: "app_key", device_key_id: "k", signature: "s" }, state: "queued", reason: null }],
    });
    await renderHome();

    expect(await screen.findByLabelText(/^Entrada, 9:02, por enviar/)).toBeTruthy();
    expect(screen.getByText(/Su marca quedó guardada y firmada en el teléfono; se envía sola al volver la red\./)).toBeTruthy();
  });

  it("after the exit keeps only the way back, small; Marcar asks before opening the day again", async () => {
    const out = { type: "end", time: "18:04", at: "2026-12-08T00:04:00Z" };
    mockedFetch.mockResolvedValue(home(day([start, out], ["start"])));
    await renderHome();

    // The total stays hidden with the hours: the exit time is said instead.
    expect(await screen.findByText("Jornada completa · salió a las 18:04")).toBeTruthy();
    expect(screen.getByLabelText("Comida, sin marca")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Regresé a trabajar" }));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/mark", params: { type: "start" } });
  });

  it("says «terminada», not «completa», when the day ended short of its hours", async () => {
    const out = { type: "end", time: "09:05", at: "2026-12-07T15:05:00Z" };
    mockedFetch.mockResolvedValue(home(day([start, out], ["start"])));
    await renderHome();

    expect(await screen.findByText("Jornada terminada · salió a las 9:05")).toBeTruthy();
    expect(screen.queryByText(/Jornada completa/)).toBeNull();
  });

  it.each([null, 0])("says «terminada» when there was no agreed day to complete (schedule %p)", async (minutes) => {
    const out = { type: "end", time: "18:04", at: "2026-12-08T00:04:00Z" };
    mockedFetch.mockResolvedValue(home({ ...day([start, out], ["start"]), schedule: minutes === null ? null : { start: null, minutes } }));
    await renderHome();

    expect(await screen.findByText("Jornada terminada · salió a las 18:04")).toBeTruthy();
    expect(screen.queryByText(/Jornada completa/)).toBeNull();
  });

  it("puts the amber note of a flagged mark right under the card, before the day's summary", async () => {
    useSession.setState({ verifiedAt: NOW });
    useMarkFlags.setState({ date: "2026-12-07", flags: { "start@9:02": { reason: "outside_zone", meters: 600 } } });
    await renderHome();

    await screen.findByText(/La entrada de las 9:02 quedó fuera de la zona/);
    // In the order of the screen: the note first, then the summary.
    const [first, second] = screen.getAllByText(/quedó fuera de la zona|^Sale a las/);
    expect(first).toHaveTextContent(/quedó fuera de la zona/);
    expect(second).toHaveTextContent(/^Sale a las/);
    useMarkFlags.setState({ date: null, flags: {} });
  });

  it("leaves vacations out of Hoy: they live in Semana", async () => {
    mockedFetch.mockResolvedValue(home(day([start], ["end"]), [{ key: "vacations", label: "Mis vacaciones", description: "Tiene 12 días disponibles", pending: 0, externalUrl: null }]));
    await renderHome();

    await screen.findByText("Trabajando desde las 9:02");
    expect(screen.queryByText("Mis vacaciones")).toBeNull();
  });

  it("asks to sign the agreement before any marking, when it is pending", async () => {
    const punch = { now: "2026-12-07T18:12:00Z", center: "Oficinas Querétaro", timezone: "America/Mexico_City", mode: "onsite", marks: [], next: ["start"], qrTypes: [], zones: [], agreement: { version: 2, body: "Texto" } };
    const body = home(day([], ["start"]));
    mockedFetch.mockImplementation((path: string) => Promise.resolve(path.endsWith("/punch") ? punch : body));
    await renderHome();

    expect(await screen.findByText("Falta firmar su acuerdo")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Marcar entrada" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Leer y firmar mi acuerdo" }));
    expect(router.push).toHaveBeenCalledWith("/agreement");
  });

  it("before the entry says the day agreed and offers the entry", async () => {
    mockedFetch.mockResolvedValue(home(day([], ["start"])));
    await renderHome();

    expect(await screen.findByText("de 9:00 a 17:00")).toBeTruthy();
    expect(screen.getByText("Aún no marca su entrada")).toBeTruthy();
    expect(screen.getByLabelText("Entrada, sigue, a las 9:00")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ver mis horas" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Marcar entrada" }));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/mark", params: { type: "start" } });
  });

  it("shows no marking when the company does not keep attendance in the app", async () => {
    mockedFetch.mockResolvedValue(home(null));
    await renderHome();

    expect(await screen.findByText("Alba del Bajío")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ver mis horas" })).toBeNull();
    expect(screen.queryByText("Marcas de hoy")).toBeNull();
  });

  it("offers to retry after an error", async () => {
    mockedFetch.mockRejectedValueOnce(new ApiError("too_many_requests", 429));
    await renderHome();

    expect(await screen.findByText("Espere un momento.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reintentar"));

    expect(await screen.findByText("Trabajando desde las 9:02")).toBeTruthy();
  });

  it("ends the local session when the server says it expired", async () => {
    mockedFetch.mockRejectedValue(new ApiError("session_expired", 401));
    await renderHome();

    // Said calmly, with why and what is kept: the marks already sent stay.
    expect(await screen.findByText("Su sesión terminó")).toBeTruthy();
    expect(screen.getByText("Por seguridad, vuelva a entrar con su llave. Sus marcas siguen guardadas.")).toBeTruthy();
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

  it("forgets the device key when its company no longer exists", async () => {
    mockedFetch.mockRejectedValue(new ApiError("company_gone", 401));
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

    expect(await screen.findByText(/Canceló la verificación\./)).toBeTruthy();
    expect(screen.getByText(/No se registró ninguna marca\./)).toBeTruthy();
    await act(() => {
      jest.advanceTimersByTime(4_000);
    });

    expect(screen.queryByText(/Canceló la verificación\./)).toBeNull();
    expect(useFlash.getState().message).toBeNull();
    jest.useRealTimers();
  });
});
