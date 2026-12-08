import { ApiError, apiFetch } from "../../lib/api";
import { fetchNotices, saveNotices, topicLine, type Notices } from "../../lib/notices";
import { withProof } from "../../lib/proof";

jest.mock("../../lib/api", () => ({ ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"), apiFetch: jest.fn() }));
jest.mock("../../lib/proof", () => ({
  withProof: jest.fn((session: { token: string }, run: (token: string) => Promise<unknown>) => run(session.token)),
}));

const SESSION = { slug: "alba", name: "Ximena", token: "s-1" };

const NOTICES: Notices = {
  mobileEnding: "4321",
  topics: [
    { topic: "attendance", label: "Asistencia", muted: false, canMute: true },
    { topic: "documents", label: "Documentos", muted: false, canMute: false },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe("Mis avisos", () => {
  it("reads the topics the company sends by WhatsApp", async () => {
    jest.mocked(apiFetch).mockResolvedValue(NOTICES);

    await expect(fetchNotices(SESSION)).resolves.toEqual(NOTICES);
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/notices", { sessionToken: "s-1" });
  });

  it("reads a person without a mobile", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ mobileEnding: null, topics: [] });

    await expect(fetchNotices(SESSION)).resolves.toEqual({ mobileEnding: null, topics: [] });
  });

  it("refuses an answer it does not understand", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ mobileEnding: 4321, topics: [] });

    await expect(fetchNotices(SESSION)).rejects.toEqual(new ApiError("invalid_response", 200));
  });

  it("saves the muted topics behind a recent proof", async () => {
    const renewed = jest.fn(() => Promise.resolve());
    jest.mocked(apiFetch).mockResolvedValue({ ...NOTICES, topics: [{ topic: "attendance", label: "Asistencia", muted: true, canMute: true }] });

    const saved = await saveNotices(SESSION, ["attendance"], renewed);

    expect(saved.topics[0]?.muted).toBe(true);
    expect(withProof).toHaveBeenCalledWith(SESSION, expect.any(Function), renewed);
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/notices", { method: "PUT", sessionToken: "s-1", body: { muted: ["attendance"] } });
  });

  it("says what a topic sends, or why it always arrives", () => {
    expect(topicLine({ topic: "leave", label: "Vacaciones", muted: false, canMute: true })).toBe("Respuesta a sus solicitudes, días disponibles y días por vencer.");
    expect(topicLine({ topic: "documents", label: "Documentos", muted: false, canMute: false })).toBe("Piden acuse con plazo legal.");
    expect(topicLine({ topic: "new_topic", label: "Otro", muted: false, canMute: true })).toBeNull();
  });
});
