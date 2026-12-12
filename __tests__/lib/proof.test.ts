import { authenticateAsync } from "expo-local-authentication";

import { ApiError } from "../../lib/api";
import { readDevice, signIn } from "../../lib/auth";
import { confirmLocally, NotSentError, withFreshProof, withProof } from "../../lib/proof";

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

describe("withFreshProof", () => {
  const PROMPT = "Confirme que es usted para pedir el reembolso";

  it("always asks for the finger or face first, opens a fresh session and runs once with it", async () => {
    const run = jest.fn().mockResolvedValue("sent");
    const onRenewed = jest.fn().mockResolvedValue(undefined);

    await expect(withFreshProof(session, run, onRenewed, PROMPT)).resolves.toBe("sent");

    expect(authenticateAsync).toHaveBeenCalledWith({ promptMessage: PROMPT });
    expect(signIn).toHaveBeenCalledWith("acme", "key-1");
    expect(onRenewed).toHaveBeenCalledWith({ ...session, token: "new" });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith("new");
    expect(jest.mocked(onRenewed).mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(run).mock.invocationCallOrder[0] ?? 0);
  });

  it("lets a key in the hardware ask for the face itself, with the step's words", async () => {
    jest.mocked(readDevice).mockResolvedValue({ ...device, privateKey: "", hardware: true });
    const run = jest.fn().mockResolvedValue("sent");

    await expect(withFreshProof(session, run, jest.fn().mockResolvedValue(undefined), PROMPT)).resolves.toBe("sent");

    expect(authenticateAsync).not.toHaveBeenCalled();
    expect(signIn).toHaveBeenCalledWith("acme", "key-1", PROMPT);
    expect(run).toHaveBeenCalledWith("new");
  });

  it("says «Confirme que es usted» when the step gives no words", async () => {
    await withFreshProof(session, jest.fn().mockResolvedValue("sent"), jest.fn().mockResolvedValue(undefined));

    expect(authenticateAsync).toHaveBeenCalledWith({ promptMessage: "Confirme que es usted" });
  });

  it("asks nothing of the server when the person cancels", async () => {
    jest.mocked(authenticateAsync).mockResolvedValue({ success: false, error: "user_cancel" });
    const run = jest.fn();

    await expect(withFreshProof(session, run, jest.fn(), PROMPT)).rejects.toMatchObject({ code: "cancelled" });

    expect(signIn).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("says nothing went when the signal fails while the session is renewed, before the request", async () => {
    jest.mocked(signIn).mockRejectedValue(new ApiError("network_error", 0));
    const run = jest.fn();

    const failure: unknown = await withFreshProof(session, run, jest.fn(), PROMPT).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(NotSentError);
    expect(failure).toMatchObject({ code: "network_error" });
    expect(run).not.toHaveBeenCalled();
  });

  it("leaves a failure of the request itself as it came: it may have gone", async () => {
    const run = jest.fn().mockRejectedValue(new ApiError("network_error", 0));

    const failure: unknown = await withFreshProof(session, run, jest.fn().mockResolvedValue(undefined), PROMPT).catch((error: unknown) => error);

    expect(failure).toMatchObject({ code: "network_error" });
    expect(failure).not.toBeInstanceOf(NotSentError);
  });

  it("asks for a new invitation when the phone has no key", async () => {
    jest.mocked(readDevice).mockResolvedValue(null);
    const run = jest.fn();

    await expect(withFreshProof(session, run, jest.fn(), PROMPT)).rejects.toMatchObject({ code: "key_unusable" });
    expect(run).not.toHaveBeenCalled();
  });
});

describe("confirmLocally", () => {
  it("says whether the person confirmed with the finger or face, asking nothing of the server", async () => {
    await expect(confirmLocally("Confirme que es usted para guardar el gasto")).resolves.toBe(true);
    expect(authenticateAsync).toHaveBeenCalledWith({ promptMessage: "Confirme que es usted para guardar el gasto" });

    jest.mocked(authenticateAsync).mockResolvedValue({ success: false, error: "user_cancel" });
    await expect(confirmLocally("Confirme que es usted para guardar el gasto")).resolves.toBe(false);

    expect(signIn).not.toHaveBeenCalled();
  });
});
