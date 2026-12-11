import { ApiError, apiFetch } from "../../lib/api";
import { fetchUpcoming } from "../../lib/upcoming";

jest.mock("../../lib/api", () => ({ ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"), apiFetch: jest.fn() }));

const WORKDAY = { date: "2026-12-09", off: null, schedule: { start: "09:00", minutes: 480, lunchMinutes: null, lunchCountedMinutes: null, lunchRule: null, startsAt: "2026-12-09T15:00:00Z", endsAt: "2026-12-09T23:00:00Z" } };

beforeEach(() => {
  jest.clearAllMocks();
});

describe("fetchUpcoming", () => {
  it("reads the days of the person with the instants each one starts and ends", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ timezone: "America/Mexico_City", days: [WORKDAY, { date: "2026-12-10", off: "holiday", schedule: null }] });

    await expect(fetchUpcoming("acme", "s-1")).resolves.toEqual([
      { date: "2026-12-09", off: null, schedule: { startsAt: "2026-12-09T15:00:00Z", endsAt: "2026-12-09T23:00:00Z" } },
      { date: "2026-12-10", off: "holiday", schedule: null },
    ]);
    expect(apiFetch).toHaveBeenCalledWith("/companies/acme/schedule", { sessionToken: "s-1" });
  });

  it("keeps a day without a start time, and reads a reason it does not know as none", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ days: [{ date: "2026-12-09", off: "strike", schedule: { startsAt: null, endsAt: null } }] });

    await expect(fetchUpcoming("acme", "s-1")).resolves.toEqual([{ date: "2026-12-09", off: null, schedule: { startsAt: null, endsAt: null } }]);
  });

  it.each([
    ["no days", {}],
    ["a day without a date", { days: [{ off: null, schedule: null }] }],
    ["an instant that is not one", { days: [{ ...WORKDAY, schedule: { startsAt: "luego", endsAt: null } }] }],
  ])("refuses an answer with %s", async (_, body) => {
    jest.mocked(apiFetch).mockResolvedValue(body);

    await expect(fetchUpcoming("acme", "s-1")).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("lets the server's refusal through, so the reminders fall back to today", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("not_found", 404));

    await expect(fetchUpcoming("acme", "s-1")).rejects.toMatchObject({ status: 404 });
  });
});
