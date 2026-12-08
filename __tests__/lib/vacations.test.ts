import { authenticateAsync } from "expo-local-authentication";

import { ApiError, apiFetch } from "../../lib/api";
import { readDevice, signIn } from "../../lib/auth";
import { cancelLeave, fetchVacations, previewLeave, requestLeave, type LeaveRequest, type Vacations } from "../../lib/vacations";

jest.mock("../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../lib/auth", () => ({ readDevice: jest.fn(), signIn: jest.fn() }));
jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));

const mockedFetch = jest.mocked(apiFetch);
const SESSION = { slug: "alba", name: "Ximena", token: "s-1" };

const REQUEST: LeaveRequest = {
  id: "r-1",
  type: null,
  startsOn: "2026-12-22",
  endsOn: "2026-12-24",
  workingDays: 3,
  status: "pending",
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
  requests: { data: [REQUEST], page: 1, lastPage: 1, total: 1 },
  types: [{ id: "t-1", name: "Permiso con goce" }],
  holidays: ["2026-12-25"],
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe("fetchVacations", () => {
  it("reads the balance, the requests of the page and the holidays", async () => {
    mockedFetch.mockResolvedValue(VACATIONS);

    await expect(fetchVacations("alba", "s-1", 2)).resolves.toEqual(VACATIONS);
    expect(mockedFetch).toHaveBeenCalledWith("/companies/alba/vacations?page=2", { sessionToken: "s-1" });
  });

  it("refuses an answer without its periods", async () => {
    mockedFetch.mockResolvedValue({ ...VACATIONS, periods: null });

    await expect(fetchVacations("alba", "s-1", 1)).rejects.toMatchObject({ code: "invalid_response" });
  });
});

describe("previewLeave", () => {
  const ASK = { startsOn: "2026-12-22", endsOn: "2026-12-26", leaveTypeId: null };

  it("tells the working days before asking, without writing", async () => {
    mockedFetch.mockResolvedValue({ workingDays: 3, hadBalance: true, shortBy: 0, continuousNotice: false });

    await expect(previewLeave("alba", "s-1", ASK)).resolves.toEqual({
      kind: "preview",
      preview: { workingDays: 3, hadBalance: true, shortBy: 0, continuousNotice: false },
    });
    expect(mockedFetch).toHaveBeenCalledWith("/companies/alba/vacations/preview", { method: "POST", sessionToken: "s-1", body: ASK });
  });

  it("returns why the dates cannot be asked for", async () => {
    mockedFetch.mockRejectedValue(new ApiError("leave_refused", 422, { code: "leave_refused", reason: "overlaps" }));

    await expect(previewLeave("alba", "s-1", ASK)).resolves.toEqual({ kind: "refused", reason: "overlaps" });
  });
});

describe("requestLeave", () => {
  const ASK = { startsOn: "2026-12-22", endsOn: "2026-12-24", leaveTypeId: null, note: "" };

  it("sends the request and returns it as the list shows it", async () => {
    mockedFetch.mockResolvedValue({ request: REQUEST });

    await expect(requestLeave(SESSION, ASK, jest.fn())).resolves.toEqual({ kind: "sent", request: REQUEST });
    expect(mockedFetch).toHaveBeenCalledWith("/companies/alba/vacations/requests", { method: "POST", sessionToken: "s-1", body: ASK });
  });

  it("confirms who it is when the server asks for recent proof, then sends again", async () => {
    const onRenewed = jest.fn(() => Promise.resolve());
    mockedFetch.mockRejectedValueOnce(new ApiError("proof_required", 403)).mockResolvedValueOnce({ request: REQUEST });
    jest.mocked(authenticateAsync).mockResolvedValue({ success: true });
    jest.mocked(readDevice).mockResolvedValue({ deviceKeyId: "k-1", publicKey: "pub", privateKey: "priv", slug: "alba" });
    jest.mocked(signIn).mockResolvedValue({
      session: { token: "s-2", idleMinutes: 30, expiresAt: "2026-12-08T08:00:00Z" },
      person: { firstName: "Ximena", fullName: "Ximena Chávez" },
    });

    await expect(requestLeave(SESSION, ASK, onRenewed)).resolves.toEqual({ kind: "sent", request: REQUEST });
    expect(onRenewed).toHaveBeenCalledWith({ ...SESSION, token: "s-2" });
    expect(mockedFetch).toHaveBeenLastCalledWith("/companies/alba/vacations/requests", { method: "POST", sessionToken: "s-2", body: ASK });
  });

  it("returns the portal's reason when the request is refused", async () => {
    mockedFetch.mockRejectedValue(new ApiError("leave_refused", 422, { code: "leave_refused", reason: "in_the_past" }));

    await expect(requestLeave(SESSION, ASK, jest.fn())).resolves.toEqual({ kind: "refused", reason: "in_the_past" });
  });
});

describe("cancelLeave", () => {
  it("cancels its own request", async () => {
    const cancelled = { ...REQUEST, status: "cancelled", statusLabel: "Cancelada", canCancel: false };
    mockedFetch.mockResolvedValue({ request: cancelled });

    await expect(cancelLeave(SESSION, "r-1", jest.fn())).resolves.toEqual({ kind: "cancelled", request: cancelled });
    expect(mockedFetch).toHaveBeenCalledWith("/companies/alba/vacations/requests/r-1/cancel", { method: "POST", sessionToken: "s-1" });
  });

  it("says when RH already decided it", async () => {
    mockedFetch.mockRejectedValue(new ApiError("already_decided", 422, { code: "already_decided" }));

    await expect(cancelLeave(SESSION, "r-1", jest.fn())).resolves.toEqual({ kind: "already_decided" });
  });
});
