import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import RequestScreen from "../../../components/vacations/request-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { useFlash } from "../../../lib/flash";
import { fetchVacations, previewLeave, requestLeave, type LeaveRequest, type Vacations } from "../../../lib/vacations";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn() } }));
jest.mock("../../../lib/vacations", () => ({
  ...jest.requireActual<typeof import("../../../lib/vacations")>("../../../lib/vacations"),
  fetchVacations: jest.fn(),
  previewLeave: jest.fn(),
  requestLeave: jest.fn(),
}));

const VACATIONS: Vacations = {
  today: "2026-12-07",
  periods: [{ year: 2026, granted: 14, available: 12, enjoyBy: "2027-06-15", mayPrescribe: false }],
  advanced: 0,
  waiting: 0,
  requests: { data: [], page: 1, lastPage: 1, total: 0 },
  types: [{ id: "t-1", name: "Permiso con goce" }, { id: "t-2", name: "Permiso sin goce" }],
  holidays: ["2026-12-25"],
};

const SENT: LeaveRequest = {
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

async function renderRequest() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <RequestScreen />
    </QueryClientProvider>,
  );
}

async function pickRange() {
  await fireEvent.press(await screen.findByRole("button", { name: "martes 22 de diciembre" }));
  await fireEvent.press(screen.getByRole("button", { name: "sábado 26 de diciembre" }));
}

beforeEach(() => {
  jest.clearAllMocks();
  useFlash.setState({ message: null });
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(fetchVacations).mockResolvedValue(VACATIONS);
  jest.mocked(previewLeave).mockResolvedValue({ kind: "preview", preview: { workingDays: 3, hadBalance: true, shortBy: 0, continuousNotice: false } });
  jest.mocked(requestLeave).mockResolvedValue({ kind: "sent", request: SENT });
});

describe("Pedir días", () => {
  it("counts as left only the free days, not the ones already waiting", async () => {
    jest.mocked(fetchVacations).mockResolvedValue({ ...VACATIONS, waiting: 2 });
    await renderRequest();

    expect(await screen.findByText("Le quedan 10 días libres. Quien la apruebe verá su solicitud.")).toBeTruthy();
  });

  it("opens on the month of today with the holidays marked and the past closed", async () => {
    await renderRequest();

    expect(await screen.findByText("Diciembre 2026")).toBeTruthy();
    expect(screen.getByText("Le quedan 12 días libres. Quien la apruebe verá su solicitud.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "viernes 25 de diciembre, festivo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "jueves 3 de diciembre" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Enviar solicitud" })).toBeDisabled();
  });

  it("asks the working days of the dates picked and says what would be left", async () => {
    await renderRequest();
    await pickRange();

    expect(screen.getByText("mar 22 dic")).toBeTruthy();
    expect(screen.getByText("sáb 26 dic")).toBeTruthy();
    expect(await screen.findByText("Son 3 días laborables. El 25 de diciembre es festivo y no cuenta. Le quedarían 9.")).toBeTruthy();
    expect(previewLeave).toHaveBeenCalledWith("alba", "s-1", { startsOn: "2026-12-22", endsOn: "2026-12-26", leaveTypeId: null });
  });

  it("sends the request and stamps it before going back", async () => {
    // Read again after sending: the 3 days now wait, as Vacaciones will show.
    jest.mocked(fetchVacations).mockResolvedValueOnce(VACATIONS).mockResolvedValue({ ...VACATIONS, waiting: 3 });
    await renderRequest();
    await pickRange();
    await screen.findByText(/^Son 3 días laborables\./);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar solicitud" }));

    expect(requestLeave).toHaveBeenCalledWith(
      { slug: "alba", name: "Ximena Chávez", token: "s-1" },
      { startsOn: "2026-12-22", endsOn: "2026-12-26", leaveTypeId: null, note: "" },
      expect.any(Function),
    );
    expect(await screen.findByRole("header", { name: "Solicitud enviada" })).toBeTruthy();
    expect(screen.getByRole("image", { name: "Sello: vacaciones solicitadas, 3 días, del 22 al 26 de diciembre de 2026" })).toBeTruthy();
    expect(screen.getByText("La verá quien la aprueba")).toBeTruthy();
    expect(screen.getByText("Le avisamos cuando responda. Mientras, esos 3 días cuentan como «en espera» y le quedan 9 libres.")).toBeTruthy();
    expect(useFlash.getState().message).toBeNull();
    expect(router.back).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: "Listo" }));

    expect(router.back).toHaveBeenCalled();
  });

  it("keeps the stamp when sending renewed the session with Face ID (a new token)", async () => {
    jest.mocked(requestLeave).mockImplementation(async (session, _ask, onRenewed) => {
      await onRenewed({ ...session, token: "s-2" });
      return { kind: "sent", request: SENT };
    });
    await renderRequest();
    await pickRange();
    await screen.findByText(/^Son 3 días laborables\./);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar solicitud" }));

    expect(await screen.findByRole("header", { name: "Solicitud enviada" })).toBeTruthy();
    expect(useSession.getState().session?.token).toBe("s-2");
  });

  it("outlines the days already asked for, and explains the marks under the month", async () => {
    jest.mocked(fetchVacations).mockResolvedValue({ ...VACATIONS, requests: { data: [{ ...SENT, startsOn: "2026-12-14", endsOn: "2026-12-18" }], page: 1, lastPage: 1, total: 1 } });
    await renderRequest();

    expect(await screen.findByRole("button", { name: "lunes 14 de diciembre, ya pedido" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "viernes 18 de diciembre, ya pedido" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "sábado 19 de diciembre" })).toBeTruthy();
    // The legend says in words what each day already says to a screen reader.
    expect(screen.getByText("Festivo de su empresa, no cuenta", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("Lo que pide", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("Ya pedidos", { includeHiddenElements: true })).toBeTruthy();
  });

  it("asks a leave of the type chosen, without speaking of the balance", async () => {
    await renderRequest();
    await fireEvent.press(await screen.findByRole("tab", { name: "Permiso" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Permiso sin goce" }));
    await pickRange();

    expect(await screen.findByText(/^Son 3 días laborables\./)).toBeTruthy();
    expect(previewLeave).toHaveBeenLastCalledWith("alba", "s-1", { startsOn: "2026-12-22", endsOn: "2026-12-26", leaveTypeId: "t-2" });
    expect(screen.queryByText(/Le quedarían/)).toBeNull();
  });

  it("says why the dates cannot be asked for, and keeps the request closed", async () => {
    jest.mocked(previewLeave).mockResolvedValue({ kind: "refused", reason: "overlaps" });
    await renderRequest();
    await pickRange();

    expect(await screen.findByText("Ya tiene una solicitud en esas fechas. Cancélela o elija otras fechas.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enviar solicitud" })).toBeDisabled();
  });

  it("says when the request could not be sent", async () => {
    jest.mocked(requestLeave).mockRejectedValue(new ApiError("network_error", 0));
    await renderRequest();
    await pickRange();
    await screen.findByText(/^Son 3 días laborables\./);
    await fireEvent.press(screen.getByRole("button", { name: "Enviar solicitud" }));

    expect(await screen.findByRole("alert", { name: "Revise su conexión e intente de nuevo." })).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
  });

  it("moves to the next month", async () => {
    await renderRequest();
    await fireEvent.press(await screen.findByRole("button", { name: "Mes siguiente" }));

    expect(screen.getByText("Enero 2027")).toBeTruthy();
    expect(screen.getByRole("button", { name: "viernes 1 de enero" })).toBeTruthy();
  });
});
