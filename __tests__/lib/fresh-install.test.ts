import AsyncStorage from "@react-native-async-storage/async-storage";

import { forgetDevice } from "../../lib/auth";
import { forgetPreviousInstall } from "../../lib/fresh-install";
import { removeItem } from "../../lib/storage";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../lib/auth", () => ({ forgetDevice: jest.fn(), PENDING_KEY: "worker_pending_registration" }));
jest.mock("../../lib/storage", () => ({ removeItem: jest.fn() }));

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

describe("forgetPreviousInstall", () => {
  it("forgets what the keychain kept from an earlier install, which iOS keeps after the app is deleted", async () => {
    await forgetPreviousInstall();

    expect(forgetDevice).toHaveBeenCalled();
    expect(removeItem).toHaveBeenCalledWith("worker_session");
    expect(removeItem).toHaveBeenCalledWith("worker_pending_registration");
  });

  it("does it once: the next opens keep the session", async () => {
    await forgetPreviousInstall();
    jest.clearAllMocks();

    await forgetPreviousInstall();

    expect(forgetDevice).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
  });

  it("keeps the session of an app that was already in use before this version (an update, not an install)", async () => {
    await AsyncStorage.setItem("appearance", "dark");

    await forgetPreviousInstall();

    expect(forgetDevice).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
  });
});
