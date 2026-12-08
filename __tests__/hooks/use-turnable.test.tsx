import { renderHook } from "@testing-library/react-native";
import { lockAsync, OrientationLock, unlockAsync } from "expo-screen-orientation";

import { keepPortrait, useTurnable } from "../../hooks/use-turnable";

jest.mock("expo-screen-orientation", () => ({
  OrientationLock: { DEFAULT: 0, PORTRAIT_UP: 3 },
  lockAsync: jest.fn(() => Promise.resolve()),
  unlockAsync: jest.fn(() => Promise.resolve()),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe("useTurnable", () => {
  it("lets the phone turn sideways while the person traces, and stands it up again after", async () => {
    const { rerender, unmount } = await renderHook(({ tracing }: { tracing: boolean }) => {
      useTurnable(tracing);
    }, { initialProps: { tracing: false } });
    expect(unlockAsync).not.toHaveBeenCalled();

    await rerender({ tracing: true });
    expect(unlockAsync).toHaveBeenCalled();

    await rerender({ tracing: false });
    expect(lockAsync).toHaveBeenLastCalledWith(OrientationLock.PORTRAIT_UP);

    await unmount();
  });

  it("stands the phone up when the screen goes while tracing", async () => {
    const { unmount } = await renderHook(() => {
      useTurnable(true);
    });

    await unmount();
    expect(lockAsync).toHaveBeenLastCalledWith(OrientationLock.PORTRAIT_UP);
  });
});

describe("keepPortrait", () => {
  it("keeps the app upright, and never fails it where the system refuses", async () => {
    await keepPortrait();
    expect(lockAsync).toHaveBeenCalledWith(OrientationLock.PORTRAIT_UP);

    jest.mocked(lockAsync).mockRejectedValueOnce(new Error("no"));
    await expect(keepPortrait()).resolves.toBeUndefined();
  });
});
