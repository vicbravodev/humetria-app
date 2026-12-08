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

function home(sections: unknown[]) {
  return {
    now: "2026-12-07T15:00:00Z",
    company: { slug: "acme", name: "Constructora Acme" },
    person: { firstName: "María", fullName: "María López" },
    day: null,
    sections,
  };
}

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
    expect(screen.queryByText("Constructora Acme")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cuenta" })).toBeNull();
  });

  it("lists what the app does first, and what opens in the browser apart", async () => {
    await renderPending();

    // The account, in glass above the title, is not one of them.
    const rows = (await screen.findAllByRole("button")).filter((row) => row.props.accessibilityLabel !== "Cuenta");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveAccessibleName("Mi ingreso, 3");
    expect(rows[1]).toHaveAccessibleName("Confirme su semana, 1");
    expect(rows[2]).toHaveAccessibleName("Política por leer, 1, se abre en el navegador");
    expect(screen.getByText("En el navegador")).toBeTruthy();
    expect(screen.queryByText("Vacaciones")).toBeNull();
  });

  it.each([
    ["Mi ingreso, 3", "/onboarding"],
    ["Confirme su semana, 1", "/week"],
  ])("opens %s in the app", async (label, route) => {
    await renderPending();

    await fireEvent.press(await screen.findByLabelText(label));

    expect(router.push).toHaveBeenCalledWith(route);
  });

  it("opens vacations in the app", async () => {
    mockedFetch.mockResolvedValue(home([section("vacations", "Vacaciones", 1)]));
    await renderPending();

    await fireEvent.press(await screen.findByLabelText("Vacaciones, 1"));

    expect(router.push).toHaveBeenCalledWith("/vacations");
  });

  it("opens the rest in the browser, at the address the server gave", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderPending();

    await fireEvent.press(await screen.findByLabelText("Política por leer, 1, se abre en el navegador"));

    expect(open).toHaveBeenCalledWith("https://humetria.com.mx/me/acme/disclosure");
  });

  it("says so when nothing waits for the person", async () => {
    mockedFetch.mockResolvedValue(home([section("vacations", "Vacaciones", 0)]));
    await renderPending();

    expect(await screen.findByText("Nada pendiente")).toBeTruthy();
    expect(screen.getByText("Cuando algo espere su respuesta, aparecerá aquí.")).toBeTruthy();
    expect(screen.queryByText("En el navegador")).toBeNull();
  });

  it("offers to try again when the list does not load", async () => {
    mockedFetch.mockRejectedValueOnce(new ApiError("too_many_requests", 429)).mockResolvedValue(home([section("onboarding", "Mi ingreso", 1)]));
    await renderPending();

    await fireEvent.press(await screen.findByText("Reintentar"));

    expect(await screen.findByLabelText("Mi ingreso, 1")).toBeTruthy();
  });
});
