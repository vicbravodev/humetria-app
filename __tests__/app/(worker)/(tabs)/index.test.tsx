import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Home from "../../../../app/(worker)/(tabs)/index";
import { useSession } from "../../../../hooks/use-session";
import { ApiError, apiFetch } from "../../../../lib/api";
import { forgetDevice } from "../../../../lib/auth";
import { colors } from "../../../../lib/tokens";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("../../../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../../../lib/api")>("../../../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../../../lib/auth");

const mockedFetch = jest.mocked(apiFetch);

function section(key: string, label: string, pending = 0) {
  return { key, label, description: `Detalle de ${label}`, pending, externalUrl: null };
}

const home = {
  now: "2026-12-07T15:00:00Z",
  company: { slug: "acme", name: "Constructora Acme" },
  person: { firstName: "María", fullName: "María López" },
  day: {
    center: null,
    timezone: "America/Mexico_City",
    schedule: null,
    marks: [],
    next: ["start"],
  },
  sections: [
    section("vacations", "Vacaciones", 2),
    section("attendance", "Mi asistencia"),
    section("survey", "Encuesta"),
    section("payroll", "Nómina"),
  ],
};

function withDay(marks: unknown[], next: string[]) {
  return { ...home, day: { ...home.day, marks, next } };
}

async function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await render(
    <QueryClientProvider client={client}>
      <Home />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedFetch.mockResolvedValue(home);
  useSession.setState({ session: { slug: "acme", name: "María López", token: "s-1" } });
});

describe("Home", () => {
  it("requests the home of the company with the session token", async () => {
    await renderHome();

    await screen.findByText("Hola, María");
    expect(mockedFetch).toHaveBeenCalledWith("/companies/acme/home", { sessionToken: "s-1" });
    expect(screen.getByText("Constructora Acme")).toBeTruthy();
  });

  it("shows a loading state", async () => {
    mockedFetch.mockReturnValue(new Promise(() => undefined));
    await renderHome();

    expect(screen.getByText("Cargando…")).toBeTruthy();
  });

  it.each<[unknown[], string[], string, string | null]>([
    [[], ["start"], "No ha marcado hoy", "Sigue: Marcar entrada"],
    [[{}], ["break_start", "end"], "Jornada en curso", "Sigue: Iniciar descanso o Marcar salida"],
    [[{}, {}], ["break_end"], "En descanso", "Sigue: Terminar descanso"],
    [[{}, {}], [], "Jornada terminada", null],
    [[], [], "Sin marcas por hacer hoy", null],
  ])("reads marks %j and next %j", async (marks, next, status, action) => {
    mockedFetch.mockResolvedValue(withDay(marks, next));
    await renderHome();

    expect(await screen.findByText(status)).toBeTruthy();
    if (action === null) expect(screen.queryByText(/^Sigue:/)).toBeNull();
    else expect(screen.getByText(action)).toBeTruthy();
  });

  it("renders the attendance status inside a card", async () => {
    await renderHome();

    expect(await screen.findByTestId("attendance-card")).toHaveStyle({
      backgroundColor: colors.light.card,
      borderColor: colors.light.border,
    });
  });

  it("hides the marking section when the company does not track attendance", async () => {
    mockedFetch.mockResolvedValue({ ...home, day: null });
    await renderHome();

    await screen.findByText("Hola, María");
    expect(screen.queryByTestId("attendance-card")).toBeNull();
  });

  it("renders only the sections the app knows, with their pending count", async () => {
    await renderHome();

    expect(await screen.findByText("Vacaciones")).toBeTruthy();
    expect(screen.getByText("Mi asistencia")).toBeTruthy();
    expect(screen.getByText("Encuesta")).toBeTruthy();
    expect(screen.queryByText("Nómina")).toBeNull();
    expect(screen.getByText("Pendientes: 2")).toBeTruthy();
    expect(screen.queryByText("Pendientes: 0")).toBeNull();
  });

  it("offers to retry after an error", async () => {
    mockedFetch.mockRejectedValueOnce(new ApiError("too_many_requests", 429));
    await renderHome();

    expect(await screen.findByText("Espere un momento.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reintentar"));

    expect(await screen.findByText("Hola, María")).toBeTruthy();
  });

  it("ends the local session when the server says it expired", async () => {
    mockedFetch.mockRejectedValue(new ApiError("session_expired", 401));
    await renderHome();

    expect(await screen.findByText("Su sesión terminó.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Volver a entrar"));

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
});
