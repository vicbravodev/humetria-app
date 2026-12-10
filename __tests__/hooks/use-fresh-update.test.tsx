import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";

import { useFreshUpdate } from "../../hooks/use-fresh-update";
import { AWAY_LONG_ENOUGH_MS, type Updater } from "../../lib/fresh-update";

jest.mock("expo-updates", () => ({ isEnabled: false }));

let listener: ((state: AppStateStatus) => void) | null = null;
const remove = jest.fn();

function updater(): Updater {
  return {
    enabled: true,
    check: jest.fn(() => Promise.resolve(true)),
    download: jest.fn(() => Promise.resolve(true)),
    restart: jest.fn(() => Promise.resolve()),
  };
}

async function move(state: AppStateStatus) {
  await act(async () => {
    listener?.(state);
    for (let round = 0; round < 10; round += 1) await Promise.resolve();
  });
}

beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  listener = null;
  remove.mockClear();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, handler) => {
    listener = handler;
    return { remove };
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("useFreshUpdate", () => {
  it("applies a waiting update when the person comes back after fifteen minutes away", async () => {
    const client = updater();
    await renderHook(() => {
      useFreshUpdate(client);
    });

    await move("background");
    jest.setSystemTime(AWAY_LONG_ENOUGH_MS);
    await move("active");

    expect(client.restart).toHaveBeenCalledTimes(1);
  });

  // A short trip out (a call, the camera) never restarts the app over what the person was doing.
  it("leaves the app alone after a short trip out", async () => {
    const client = updater();
    await renderHook(() => {
      useFreshUpdate(client);
    });

    await move("background");
    jest.setSystemTime(AWAY_LONG_ENOUGH_MS - 1_000);
    await move("active");

    expect(client.check).not.toHaveBeenCalled();
  });

  it("does not look when the app only went inactive (a notification pulled down), not to the background", async () => {
    const client = updater();
    await renderHook(() => {
      useFreshUpdate(client);
    });

    await move("inactive");
    jest.setSystemTime(AWAY_LONG_ENOUGH_MS * 2);
    await move("active");

    expect(client.check).not.toHaveBeenCalled();
  });

  it("stops listening when it unmounts", async () => {
    const { unmount } = await renderHook(() => {
      useFreshUpdate(updater());
    });

    await unmount();

    expect(remove).toHaveBeenCalledTimes(1);
  });
});
