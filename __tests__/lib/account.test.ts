import { removePhone, signOut } from "../../lib/account";
import { ApiError, apiFetch } from "../../lib/api";
import { withProof } from "../../lib/proof";

jest.mock("../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../lib/proof", () => ({ withProof: jest.fn() }));

const session = { slug: "alba del bajío", name: "María López", token: "s-1" };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(apiFetch).mockResolvedValue(null);
  jest.mocked(withProof).mockImplementation((current, run) => run(current.token));
});

describe("signOut", () => {
  it("closes the session on the server, keeping the phone's key", async () => {
    await signOut(session);

    expect(apiFetch).toHaveBeenCalledWith("/companies/alba%20del%20baj%C3%ADo/session", { method: "DELETE", sessionToken: "s-1" });
  });

  it("still lets the person out when the server cannot be reached", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("network_error", 0));

    await expect(signOut(session)).resolves.toBeUndefined();
  });
});

describe("removePhone", () => {
  it("revokes the phone's key with recent proof", async () => {
    const onRenewed = jest.fn();

    await removePhone(session, onRenewed);

    expect(withProof).toHaveBeenCalledWith(session, expect.any(Function), onRenewed);
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba%20del%20baj%C3%ADo/device", { method: "DELETE", sessionToken: "s-1" });
  });

  it("fails when the server does not revoke it, so the phone keeps its key", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("network_error", 0));

    await expect(removePhone(session, jest.fn())).rejects.toMatchObject({ code: "network_error" });
  });
});
