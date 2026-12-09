import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Linking } from "react-native";

import PendingScreen from "../../../components/pending/pending-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError, apiFetch } from "../../../lib/api";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../../lib/api")>("../../../lib/api"),
  apiFetch: jest.fn(),
}));

const mockedFetch = jest.mocked(apiFetch);

function section(key: string, label: string, pending: number, externalUrl: string | null = null) {
  return { key, label, description: `Detalle de ${label}`, pending, externalUrl };
}

function home(sections: unknown[], day: unknown = null) {
  return {
    now: "2026-12-09T20:00:00Z",
    company: { slug: "acme", name: "Constructora Acme" },
    person: { firstName: "María", fullName: "María López" },
    day,
    sections,
  };
}

const WORKING = {
  center: "CEDIS",
  timezone: "America/Mexico_City",
  schedule: { start: "09:00", minutes: 480, lunchMinutes: 60, lunchCountedMinutes: 0, lunchRule: "discontinuous" },
  marks: [{ type: "start", time: "09:22", at: "2026-12-09T15:22:00Z" }],
  next: ["break_start", "end"],
};

async function renderPending() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <PendingScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: { slug: "acme", name: "María López", token: "s-1" } });
  mockedFetch.mockResolvedValue(
    home([
      section("disclosure", "Política por leer", 1, "https://humetria.com.mx/me/acme/disclosure"),
      section("attendance", "Confirme su semana", 1),
      section("onboarding", "Mi ingreso", 3),
      section("vacations", "Vacaciones", 0),
    ]),
  );
});

describe("Pendientes", () => {
  it("leaves the company's logo to Hoy and Cuenta: the title alone on top", async () => {
    await renderPending();

    expect(await screen.findByText("Pendientes")).toBeTruthy();
    expect(screen.getByText("Lo que espera su respuesta.")).toBeTruthy();
    expect(screen.queryByText("Constructora Acme")).toBeNull();
  });

  it("shows each pending as a card with its own button: the app's first, the browser's after", async () => {
    await renderPending();

    const buttons = await screen.findAllByRole("button");
    expect(buttons).toHaveLength(3);
    expect(buttons[0]).toHaveAccessibleName("Completar expediente: Faltan 3 documentos");
    expect(buttons[1]).toHaveAccessibleName("Revisar y confirmar: Confirmar la semana pasada");
    expect(buttons[2]).toHaveAccessibleName("Abrir: Política por leer, se abre en el navegador");
    expect(screen.getByText("Mi ingreso")).toBeTruthy();
    expect(screen.getByText("Su semana")).toBeTruthy();
    expect(screen.getByText("En el navegador")).toBeTruthy();
    expect(screen.queryByText("Vacaciones")).toBeNull();
  });

  it("asks for today's exit first while the person works, and opens Marcar on it", async () => {
    mockedFetch.mockResolvedValue(home([section("onboarding", "Mi ingreso", 1)], WORKING));
    await renderPending();

    expect(await screen.findByText("Marcar su salida")).toBeTruthy();
    expect(screen.getByText("Hoy")).toBeTruthy();
    expect(screen.getByText("Entró a las 9:22.")).toBeTruthy();
    expect(screen.getAllByRole("button")[0]).toHaveAccessibleName("Marcar salida: Marcar su salida");

    await fireEvent.press(screen.getByLabelText("Marcar salida: Marcar su salida"));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/mark", params: { type: "end" } });
  });

  it.each([
    ["Completar expediente: Faltan 3 documentos", "/onboarding"],
    ["Revisar y confirmar: Confirmar la semana pasada", "/week"],
  ])("opens %s in the app", async (label, route) => {
    await renderPending();

    await fireEvent.press(await screen.findByLabelText(label));

    expect(router.push).toHaveBeenCalledWith(route);
  });

  it("opens vacations in the app", async () => {
    mockedFetch.mockResolvedValue(home([section("vacations", "Vacaciones", 1)]));
    await renderPending();

    await fireEvent.press(await screen.findByLabelText("Revisar: 1 solicitud espera su respuesta"));

    expect(router.push).toHaveBeenCalledWith("/vacations");
  });

  it("opens the rest in the browser, at the address the server gave", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderPending();

    await fireEvent.press(await screen.findByLabelText("Abrir: Política por leer, se abre en el navegador"));

    expect(open).toHaveBeenCalledWith("https://humetria.com.mx/me/acme/disclosure");
  });

  it("says all is done when nothing waits for the person", async () => {
    mockedFetch.mockResolvedValue(home([section("vacations", "Vacaciones", 0)]));
    await renderPending();

    expect(await screen.findByText("Todo al día")).toBeTruthy();
    expect(screen.getByText("Aquí aparece lo que espera su respuesta: marcar, confirmar su semana o completar su expediente.")).toBeTruthy();
    expect(screen.queryByText("En el navegador")).toBeNull();
  });

  it("offers to try again when the list does not load", async () => {
    mockedFetch.mockRejectedValueOnce(new ApiError("too_many_requests", 429)).mockResolvedValue(home([section("onboarding", "Mi ingreso", 1)]));
    await renderPending();

    await fireEvent.press(await screen.findByText("Reintentar"));

    expect(await screen.findByLabelText("Completar expediente: Falta 1 documento")).toBeTruthy();
  });
});
