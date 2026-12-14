import { APP_VERSION, ApiError, apiFetch } from "../../lib/api";
import { fetchOnboarding, readSign, saveData, signDocument, uploadDocument, type Onboarding, type OnboardingData } from "../../lib/onboarding";
import { withProof } from "../../lib/proof";
import { signWithPhone } from "../../lib/unlock";

jest.mock("../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../lib/proof", () => ({ withProof: jest.fn((session: { token: string }, run: (token: string) => Promise<unknown>) => run(session.token)) }));
jest.mock("../../lib/unlock", () => ({ signWithPhone: jest.fn(() => Promise.resolve("sig")) }));

const SESSION = { slug: "alba", name: "Ximena", token: "s-1" };
const RENEWED = jest.fn(() => Promise.resolve());

const ONBOARDING: Onboarding = {
  startsOn: "2026-12-01",
  started: false,
  center: "CEDIS Escobedo",
  progress: { ready: 1, total: 3 },
  documents: [{ id: "d-1", name: "Comprobante de domicilio", required: true, status: "rejected", rejection: { reason: "No se lee", note: "La foto salió borrosa." } }],
  identity: { curp: null, rfc: null, nss: null },
  contract: { maritalStatus: null, nationality: null, address: null, genderConfirmed: null, beneficiaries: [] },
  maritalStatuses: [{ value: "single", label: "Soltero(a)" }],
  contractSheet: { printable: true, kind: "indefinite", acknowledged: false, sign: { kind: "onboarding.contract", reference: "c-1" } },
};

const DATA: OnboardingData = { curp: "CARX920314MQTHSM09", rfc: "", nss: "", gender_confirmed: "yes", marital_status: "single", nationality: "Mexicana", address: "", beneficiaries: [] };

beforeEach(() => {
  jest.clearAllMocks();
});

describe("fetchOnboarding", () => {
  it("reads the file with recent proof", async () => {
    jest.mocked(apiFetch).mockResolvedValue(ONBOARDING);

    await expect(fetchOnboarding(SESSION, RENEWED)).resolves.toEqual(ONBOARDING);
    expect(withProof).toHaveBeenCalledWith(SESSION, expect.any(Function), RENEWED);
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/onboarding", { sessionToken: "s-1" });
  });

  it("reads a file whose first day RH has not set yet", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ ...ONBOARDING, startsOn: null, started: false });

    await expect(fetchOnboarding(SESSION, RENEWED)).resolves.toMatchObject({ startsOn: null });
  });

  it("refuses a first day that is neither a date nor empty", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ ...ONBOARDING, startsOn: 20261201 });

    await expect(fetchOnboarding(SESSION, RENEWED)).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("refuses an answer without its documents", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ ...ONBOARDING, documents: null });

    await expect(fetchOnboarding(SESSION, RENEWED)).rejects.toMatchObject({ code: "invalid_response" });
  });
});

describe("uploadDocument", () => {
  const fetchSpy = jest.spyOn(global, "fetch");

  it("sends the photo as a file with the session", async () => {
    const blob = new Blob(["jpg"], { type: "image/jpeg" });
    fetchSpy.mockResolvedValueOnce(new Response(blob)).mockResolvedValueOnce(new Response(JSON.stringify({ document: { id: "d-1", status: "uploaded" } }), { status: 201 }));

    await expect(uploadDocument(SESSION, "d-1", { uri: "file:///photo.jpg", name: "comprobante.jpg" }, RENEWED)).resolves.toEqual({ kind: "saved" });
    expect(fetchSpy).toHaveBeenNthCalledWith(1, "file:///photo.jpg");
    const [url, init] = fetchSpy.mock.calls[1] ?? ["", undefined];
    expect(url).toBe("http://localhost/api/worker/v1/companies/alba/onboarding/documents/d-1");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer s-1", "X-App-Version": APP_VERSION });
    expect(init?.body instanceof FormData ? init.body.get("file") : null).toBeInstanceOf(Blob);
  });

  it("returns what the module refused, by field", async () => {
    fetchSpy.mockResolvedValueOnce(new Response(new Blob(["x"]))).mockResolvedValueOnce(new Response(JSON.stringify({ code: "onboarding_refused", fields: { file: "El archivo pesa más de 10 MB." } }), { status: 422 }));

    await expect(uploadDocument(SESSION, "d-1", { uri: "file:///big.jpg", name: "big.jpg" }, RENEWED)).resolves.toEqual({ kind: "refused", fields: { file: "El archivo pesa más de 10 MB." } });
  });

  it("says when there is no connection", async () => {
    fetchSpy.mockRejectedValueOnce(new TypeError("Network request failed"));

    await expect(uploadDocument(SESSION, "d-1", { uri: "file:///p.jpg", name: "p.jpg" }, RENEWED)).rejects.toMatchObject({ code: "network_error" });
  });
});

describe("saveData", () => {
  it("saves the data and returns the fields refused", async () => {
    jest.mocked(apiFetch).mockResolvedValueOnce({ saved: true });
    await expect(saveData(SESSION, DATA, RENEWED)).resolves.toEqual({ kind: "saved" });
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/onboarding/data", { method: "PUT", sessionToken: "s-1", body: { ...DATA } });

    jest.mocked(apiFetch).mockRejectedValueOnce(new ApiError("onboarding_refused", 422, { code: "onboarding_refused", fields: { curp: "Esta CURP ya está registrada en tu empresa", other: 3 } }));
    await expect(saveData(SESSION, DATA, RENEWED)).resolves.toEqual({ kind: "refused", fields: { curp: "Esta CURP ya está registrada en tu empresa" } });
  });

  it("lets any other failure through", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("network_error", 0));

    await expect(saveData(SESSION, DATA, RENEWED)).rejects.toMatchObject({ code: "network_error" });
  });
});

describe("the receipt of the contract", () => {
  const SIGN = { kind: "onboarding.contract", reference: "c-1" };

  it("reads the contract to sign, or the acta already signed", async () => {
    jest.mocked(apiFetch).mockResolvedValueOnce({ document: { title: "Contrato", text: "Texto", fileSha256: null, withStroke: true }, signed: null });
    await expect(readSign(SESSION, SIGN, RENEWED)).resolves.toEqual({ kind: "read", title: "Contrato", text: "Texto" });
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba/sign?kind=onboarding.contract&reference=c-1", { sessionToken: "s-1" });

    jest.mocked(apiFetch).mockResolvedValueOnce({ document: null, signed: { acta: "a-1", signedAt: "2026-12-08T16:24:00Z", folio: "ACT-2026-0418C2E1" } });
    await expect(readSign(SESSION, SIGN, RENEWED)).resolves.toEqual({ kind: "signed", acta: "a-1", folio: "ACT-2026-0418C2E1", signedAt: "2026-12-08T16:24:00Z" });
  });

  it("signs with the phone's key, without a stroke, and returns the acta", async () => {
    jest.mocked(apiFetch).mockResolvedValueOnce({ pending: "p-1", challenge: "Y2g", challengeExpiresAt: "" }).mockResolvedValueOnce({ acta: "a-1", folio: "ACT-2026-0418C2E1" });

    await expect(signDocument(SESSION, SIGN, null)).resolves.toEqual({ kind: "signed", acta: "a-1", folio: "ACT-2026-0418C2E1" });
    expect(apiFetch).toHaveBeenNthCalledWith(1, "/companies/alba/sign/challenge", { method: "POST", sessionToken: "s-1", body: { ...SIGN, stroke: null } });
    expect(signWithPhone).toHaveBeenCalledWith("Confirme que es usted para firmar que recibió su contrato", "Y2g", "sign:");
    expect(apiFetch).toHaveBeenNthCalledWith(2, "/companies/alba/sign", { method: "POST", sessionToken: "s-1", body: { pending: "p-1", signature: "sig" } });
  });

  it("says when the contract changed between reading and signing", async () => {
    jest.mocked(apiFetch).mockResolvedValueOnce({ pending: "p-1", challenge: "Y2g" }).mockRejectedValueOnce(new ApiError("document_changed", 409));

    await expect(signDocument(SESSION, SIGN, null)).resolves.toEqual({ kind: "changed" });
  });
});
