import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Alert, type AlertButton } from "react-native";

import DetailScreen from "../../../components/vacations/detail-screen";
import { useSession } from "../../../hooks/use-session";
import { cancelLeave, fetchVacations, type LeaveRequest, type Vacations } from "../../../lib/vacations";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn() }, useLocalSearchParams: () => ({ id: "r-1", page: "1" }) }));
jest.mock("../../../lib/vacations", () => ({
  ...jest.requireActual<typeof import("../../../lib/vacations")>("../../../lib/vacations"),
  fetchVacations: jest.fn(),
  cancelLeave: jest.fn(),
}));

const PENDING: LeaveRequest = {
  id: "r-1",
  type: null,
  startsOn: "2026-12-22",
  endsOn: "2026-12-26",
  workingDays: 3,
  status: "requested",
  statusLabel: "Pendiente",
  hadBalance: true,
  rejectionReason: null,
  canCancel: true,
};

const VACATIONS: Vacations = {
  today: "2026-12-07",
  periods: [{ year: 2026, granted: 14, available: 12, enjoyBy: "2027-06-15", mayPrescribe: false }],
  advanced: 0,
  waiting: 3,
  requests: { data: [PENDING], page: 1, lastPage: 1, total: 1 },
  types: [],
  holidays: ["2026-12-25"],
};

const alertSpy = jest.spyOn(Alert, "alert");

async function renderDetail() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <DetailScreen />
    </QueryClientProvider>,
  );
}

async function confirmCancel() {
  await fireEvent.press(await screen.findByRole("button", { name: "Cancelar solicitud" }));
  const buttons: AlertButton[] = alertSpy.mock.calls.at(-1)?.[2] ?? [];
  buttons.find((button) => button.text === "Sí, cancelar")?.onPress?.();
}

beforeEach(() => {
  jest.clearAllMocks();
  alertSpy.mockImplementation(() => undefined);
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(fetchVacations).mockResolvedValue(VACATIONS);
  jest.mocked(cancelLeave).mockResolvedValue({ kind: "cancelled", request: { ...PENDING, status: "cancelled", statusLabel: "Cancelada", canCancel: false } });
});

describe("Una solicitud", () => {
  it("shows its dates, its state, the working days with the holiday and the balance", async () => {
    await renderDetail();

    expect(await screen.findByText("22 al 26 de diciembre de 2026")).toBeTruthy();
    expect(screen.getByText("Pendiente")).toBeTruthy();
    expect(screen.getByText("3 días laborables · el 25 de diciembre es festivo")).toBeTruthy();
    expect(screen.getByText("12 hoy · 9 si la aprueban")).toBeTruthy();
  });

  it("asks before cancelling, then cancels it", async () => {
    await renderDetail();
    await confirmCancel();

    expect(alertSpy).toHaveBeenCalledWith("¿Cancelar esta solicitud?", "Sus fechas quedan libres. Si ya estaba aprobada, los días vuelven a su saldo.", expect.any(Array));
    expect(cancelLeave).toHaveBeenCalledWith({ slug: "alba", name: "Ximena Chávez", token: "s-1" }, "r-1", expect.any(Function));
    expect(await screen.findByText("Cancelada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar solicitud" })).toBeNull();
  });

  it("says when it was already decided", async () => {
    jest.mocked(cancelLeave).mockResolvedValue({ kind: "already_decided" });
    await renderDetail();
    await confirmCancel();

    expect(await screen.findByText("Esta solicitud ya se respondió y no se puede cancelar desde aquí.")).toBeTruthy();
  });

  it("shows why it was rejected and offers no cancel", async () => {
    jest.mocked(fetchVacations).mockResolvedValue({
      ...VACATIONS,
      requests: { ...VACATIONS.requests, data: [{ ...PENDING, status: "rejected", statusLabel: "Rechazada", canCancel: false, rejectionReason: "Cierre de año." }] },
    });
    await renderDetail();

    expect(await screen.findByText("Cierre de año.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar solicitud" })).toBeNull();
  });

  it("says a leave does not use vacation days", async () => {
    jest.mocked(fetchVacations).mockResolvedValue({ ...VACATIONS, requests: { ...VACATIONS.requests, data: [{ ...PENDING, type: "Permiso con goce" }] } });
    await renderDetail();

    expect(await screen.findByText("Permiso con goce")).toBeTruthy();
    expect(screen.getByText("Este permiso no usa días de vacaciones.")).toBeTruthy();
  });
});
