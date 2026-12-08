import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import VacationsScreen from "../../../components/vacations/vacations-screen";
import { useSession } from "../../../hooks/use-session";
import { fetchVacations, type LeaveRequest, type Vacations } from "../../../lib/vacations";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("../../../lib/home", () => ({
  fetchHome: jest.fn(() =>
    Promise.resolve({ now: "2026-12-07T15:00:00Z", company: { name: "Alba del Bajío" }, person: { firstName: "Ximena", fullName: "Ximena Chávez" }, day: null, sections: [] }),
  ),
}));
jest.mock("../../../lib/vacations", () => ({
  ...jest.requireActual<typeof import("../../../lib/vacations")>("../../../lib/vacations"),
  fetchVacations: jest.fn(),
}));

const PENDING: LeaveRequest = {
  id: "r-1",
  type: null,
  startsOn: "2026-12-22",
  endsOn: "2026-12-24",
  workingDays: 3,
  status: "requested",
  statusLabel: "Pendiente",
  hadBalance: true,
  rejectionReason: null,
  canCancel: true,
};

const VACATIONS: Vacations = {
  today: "2026-12-07",
  periods: [{ year: 2026, granted: 14, available: 9, enjoyBy: "2027-06-15", mayPrescribe: false }],
  advanced: 0,
  waiting: 3,
  requests: { data: [PENDING, { ...PENDING, id: "r-2", type: "Permiso con goce", startsOn: "2026-08-15", endsOn: "2026-08-15", workingDays: 1, status: "rejected", statusLabel: "Rechazada", canCancel: false }], page: 1, lastPage: 2, total: 21 },
  types: [],
  holidays: ["2026-12-25"],
};

async function renderVacations() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <VacationsScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(fetchVacations).mockResolvedValue(VACATIONS);
});

describe("Mis vacaciones", () => {
  it("names the company at the top, as the tabs", async () => {
    await renderVacations();

    expect(await screen.findByText("Alba del Bajío")).toBeTruthy();
  });

  it("shows the days available, the period and the days waiting", async () => {
    await renderVacations();

    expect(await screen.findByText("9 días")).toBeTruthy();
    expect(fetchVacations).toHaveBeenCalledWith("alba", "s-1", 1);
    expect(screen.getByText("Periodo 2026, de 14 días otorgados. Disfrútelos antes del 15 de junio de 2027. 3 días en espera de respuesta: todavía no se descuentan.")).toBeTruthy();
  });

  it("lists the requests with their state and opens one", async () => {
    await renderVacations();

    expect(await screen.findByText("22 al 24 de diciembre de 2026")).toBeTruthy();
    expect(screen.getByText("Vacaciones · 3 días")).toBeTruthy();
    expect(screen.getByText("Pendiente")).toBeTruthy();
    expect(screen.getByText("Permiso con goce · 1 día")).toBeTruthy();
    expect(screen.getByText("Rechazada")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "22 al 24 de diciembre de 2026, Vacaciones · 3 días, Pendiente" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/vacations/[id]", params: { id: "r-1", page: "1" } });
  });

  it("opens the request of days", async () => {
    await renderVacations();
    await fireEvent.press(await screen.findByRole("button", { name: "Pedir días" }));

    expect(router.push).toHaveBeenCalledWith("/vacations/request");
  });

  it("goes to the next page of requests", async () => {
    await renderVacations();
    await fireEvent.press(await screen.findByRole("button", { name: "Ver más antiguas" }));

    expect(fetchVacations).toHaveBeenLastCalledWith("alba", "s-1", 2);
  });

  it("says when there are no days yet and no requests", async () => {
    jest.mocked(fetchVacations).mockResolvedValue({ ...VACATIONS, periods: [], waiting: 0, requests: { data: [], page: 1, lastPage: 1, total: 0 } });
    await renderVacations();

    expect(await screen.findByText("Aún no tiene días disponibles")).toBeTruthy();
    expect(screen.getByText("Sus días de vacaciones aparecerán aquí en su aniversario en la empresa.")).toBeTruthy();
    expect(screen.queryByText("Sus solicitudes")).toBeNull();
  });

  it("goes back to where it was opened", async () => {
    await renderVacations();
    await fireEvent.press(await screen.findByRole("button", { name: "Regresar" }));

    expect(router.back).toHaveBeenCalled();
  });
});
