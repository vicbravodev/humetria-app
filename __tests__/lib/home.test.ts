import { ApiError, apiFetch } from "../../lib/api";
import { fetchHome } from "../../lib/home";

jest.mock("../../lib/api", () => ({ ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"), apiFetch: jest.fn() }));

const COLORS = {
  light: { primary: "#1f4fa3", onPrimary: "#ffffff", soft: "#e8eef8" },
  dark: { primary: "#9db8f0", onPrimary: "#0f1716", soft: "#1b2a45" },
};
const LOGO = { url: "https://humetria.test/logo.png", width: 120, height: 32 };

function home(company: Record<string, unknown>, marks: unknown[] = []) {
  return {
    now: "2026-12-07T15:00:00Z",
    company,
    person: { firstName: "Ximena", fullName: "Ximena Chávez Rosales" },
    day: { center: "Oficinas Querétaro", timezone: "America/Mexico_City", schedule: null, marks, next: ["break_start", "end"] },
    sections: [],
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("fetchHome", () => {
  it("ends the session when the server no longer knows the session's company", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("not_found", 404));

    await expect(fetchHome("idhyal-prueba", "s-1")).rejects.toMatchObject({ code: "company_gone", status: 401 });
  });


  it("reads the company's look: its initials, both logos and its colors", async () => {
    jest.mocked(apiFetch).mockResolvedValue(home({ slug: "alba", name: "Alba del Bajío", initials: "AB", logo: LOGO, logoDark: null, colors: COLORS }));

    const data = await fetchHome("alba", "s-1");

    expect(data.company).toEqual({ name: "Alba del Bajío", initials: "AB", logo: LOGO, logoDark: null, colors: COLORS });
  });

  it("looks like Humetría where the company set nothing, or sent a look it does not understand", async () => {
    jest.mocked(apiFetch).mockResolvedValue(home({ name: "Textiles Ruiz", initials: "TR", logo: { url: 3 }, colors: { light: COLORS.light } }));

    expect((await fetchHome("ruiz", "s-1")).company).toEqual({ name: "Textiles Ruiz", initials: "TR", logo: null, logoDark: null, colors: null });
  });

  it("reads with what each mark was proved, and none from a server that does not say it", async () => {
    jest.mocked(apiFetch).mockResolvedValue(home({ name: "Alba", initials: "A" }, [
      { type: "start", time: "09:02", at: "2026-12-07T15:02:00Z", evidence: { qr: true, zone: true, key: true } },
      { type: "break_start", time: "14:00", at: "2026-12-07T20:00:00Z" },
    ]));

    const marks = (await fetchHome("alba", "s-1")).day?.marks;

    expect(marks?.map((mark) => mark.evidence)).toEqual([{ qr: true, zone: true, key: true }, null]);
  });
});
