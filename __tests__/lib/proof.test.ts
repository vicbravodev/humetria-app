import { authenticateAsync } from "expo-local-authentication";

import { ApiError } from "../../lib/api";
import { readDevice, signIn } from "../../lib/auth";
import { withProof } from "../../lib/proof";

jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));
jest.mock("../../lib/auth", () => ({ readDevice: jest.fn(), signIn: jest.fn() }));

const session = { slug: "acme", name: "María López", token: "old" };
const device = { deviceKeyId: "key-1", publicKey: "pub", privateKey: "priv", slug: "acme" };
const renewed = { session: { token: "new", idleMinutes: 30, expiresAt: "2026-12-08T08:00:00Z" }, person: { firstName: "María", fullName: "María López" } };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(authenticateAsync).mockResolvedValue({ success: true });
  jest.mocked(readDevice).mockResolvedValue(device);
  jest.mocked(signIn).mockResolvedValue(renewed);
});

describe("withProof", () => {
  it("runs once with the session it has when the server takes it", async () => {
    const run = jest.fn().mockResolvedValue("done");
    const onRenewed = jest.fn();

    await expect(withProof(session, run, onRenewed)).resolves.toBe("done");

    expect(run).toHaveBeenCalledWith("old");
    expect(authenticateAsync).not.toHaveBeenCalled();
    expect(onRenewed).not.toHaveBeenCalled();
  });

  it("asks for the finger or face, opens a fresh session and tries again when the server wants recent proof", async () => {
    const run = jest.fn().mockRejectedValueOnce(new ApiError("proof_required", 403)).mockResolvedValue("done");
    const onRenewed = jest.fn().mockResolvedValue(undefined);

    await expect(withProof(session, run, onRenewed)).resolves.toBe("done");

    expect(authenticateAsync).toHaveBeenCalledWith({ promptMessage: "Confirme que es usted" });
    expect(signIn).toHaveBeenCalledWith("acme", "key-1");
    expect(onRenewed).toHaveBeenCalledWith({ ...session, token: "new" });
    expect(run).toHaveBeenLastCalledWith("new");
  });

  it("lets a key in the hardware ask for the face or the finger itself, once, when it signs", async () => {
    jest.mocked(readDevice).mockResolvedValue({ ...device, privateKey: "", hardware: true });
    const run = jest.fn().mockRejectedValueOnce(new ApiError("proof_required", 403)).mockResolvedValue("done");

    await expect(withProof(session, run, jest.fn().mockResolvedValue(undefined))).resolves.toBe("done");

    expect(authenticateAsync).not.toHaveBeenCalled();
    expect(signIn).toHaveBeenCalledWith("acme", "key-1", "Confirme que es usted");
  });

  it("stops when the person cancels the confirmation", async () => {
    jest.mocked(authenticateAsync).mockResolvedValue({ success: false, error: "user_cancel" });
    const run = jest.fn().mockRejectedValue(new ApiError("proof_required", 403));

    await expect(withProof(session, run, jest.fn())).rejects.toMatchObject({ code: "cancelled" });
    expect(signIn).not.toHaveBeenCalled();
  });

  it("asks for a new invitation when the phone has no key", async () => {
    jest.mocked(readDevice).mockResolvedValue(null);
    const run = jest.fn().mockRejectedValue(new ApiError("proof_required", 403));

    await expect(withProof(session, run, jest.fn())).rejects.toMatchObject({ code: "key_unusable" });
  });

  it("passes any other refusal on as it came", async () => {
    const refusal = new ApiError("leave_refused", 422);
    const run = jest.fn().mockRejectedValue(refusal);

    await expect(withProof(session, run, jest.fn())).rejects.toBe(refusal);
    expect(authenticateAsync).not.toHaveBeenCalled();
  });
});
