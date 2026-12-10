import * as Updates from "expo-updates";

import { AWAY_LONG_ENOUGH_MS, applyFreshUpdate, awayLongEnough, expoUpdater, runningUpdate, type Updater } from "../../lib/fresh-update";

jest.mock("expo-updates", () => ({
  ...jest.requireActual<object>("expo-updates/build/Updates.types"),
  isEnabled: true,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
}));

function updater(overrides: Partial<Updater> = {}): Updater {
  return {
    enabled: true,
    check: jest.fn(() => Promise.resolve(true)),
    download: jest.fn(() => Promise.resolve(true)),
    restart: jest.fn(() => Promise.resolve()),
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("awayLongEnough", () => {
  it("is false when the app never went to the background", () => {
    expect(awayLongEnough(null, 1_000_000)).toBe(false);
  });

  it("is false a second short of fifteen minutes away, and true at fifteen", () => {
    expect(awayLongEnough(0, AWAY_LONG_ENOUGH_MS - 1_000)).toBe(false);
    expect(awayLongEnough(0, AWAY_LONG_ENOUGH_MS)).toBe(true);
  });
});

describe("applyFreshUpdate", () => {
  it("restarts into an update that downloaded in time", async () => {
    const client = updater();

    await expect(applyFreshUpdate(client)).resolves.toBe("restarted");

    expect(client.restart).toHaveBeenCalledTimes(1);
  });

  it("does nothing when updates are off (development, Expo Go)", async () => {
    const client = updater({ enabled: false });

    await expect(applyFreshUpdate(client)).resolves.toBe("off");

    expect(client.check).not.toHaveBeenCalled();
  });

  it("stays when there is nothing new", async () => {
    const client = updater({ check: jest.fn(() => Promise.resolve(false)) });

    await expect(applyFreshUpdate(client)).resolves.toBe("current");

    expect(client.download).not.toHaveBeenCalled();
    expect(client.restart).not.toHaveBeenCalled();
  });

  it("stays when what downloaded is what already runs", async () => {
    const client = updater({ download: jest.fn(() => Promise.resolve(false)) });

    await expect(applyFreshUpdate(client)).resolves.toBe("current");

    expect(client.restart).not.toHaveBeenCalled();
  });

  // A slow network never holds the person: the download goes on and lands at the next launch.
  it("lets the person in when the update takes longer than the wait", async () => {
    jest.useFakeTimers();
    const client = updater({ download: jest.fn(() => new Promise<boolean>(() => undefined)) });

    const outcome = applyFreshUpdate(client, 5_000);
    await jest.advanceTimersByTimeAsync(5_000);

    await expect(outcome).resolves.toBe("slow");
    expect(client.restart).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it("lets the person in when there is no connection", async () => {
    const client = updater({ check: jest.fn(() => Promise.reject(new Error("offline"))) });

    await expect(applyFreshUpdate(client)).resolves.toBe("failed");

    expect(client.restart).not.toHaveBeenCalled();
  });
});

describe("expoUpdater", () => {
  it("finds nothing when the channel has nothing for this build", async () => {
    jest.mocked(Updates.checkForUpdateAsync).mockResolvedValue({ isAvailable: false, manifest: undefined, isRollBackToEmbedded: false, reason: Updates.UpdateCheckResultNotAvailableReason.NO_UPDATE_AVAILABLE_ON_SERVER });

    await expect(expoUpdater.check()).resolves.toBe(false);
  });

  // «Regresar OTA de producción» can send everyone back to the code the store build carries: that is applied too.
  it("takes an order to go back to the build's own code as something to apply", async () => {
    jest.mocked(Updates.checkForUpdateAsync).mockResolvedValue({ isAvailable: false, manifest: undefined, isRollBackToEmbedded: true, reason: undefined });

    await expect(expoUpdater.check()).resolves.toBe(true);
  });

  it("says whether what downloaded differs from what runs", async () => {
    jest.mocked(Updates.fetchUpdateAsync).mockResolvedValue({ isNew: false, manifest: undefined, isRollBackToEmbedded: false });

    await expect(expoUpdater.download()).resolves.toBe(false);
  });

  it("restarts with expo-updates", async () => {
    jest.mocked(Updates.reloadAsync).mockResolvedValue();

    await expoUpdater.restart();

    expect(Updates.reloadAsync).toHaveBeenCalledTimes(1);
  });
});

// Victor, 2026-12-10: from Cuenta he could not tell whether the update over the air had arrived. The store version stays (an
// update never changes it); the line says when the update it runs was published.
describe("runningUpdate", () => {
  it("says when the update that runs was published, in the phone's time", () => {
    expect(runningUpdate({ enabled: true, embedded: false, createdAt: new Date(2026, 11, 10, 17, 5) })).toBe("actualizada el 10 dic, 17:05");
  });

  it("says nothing for the code the store build carries, nor where updates are off", () => {
    expect(runningUpdate({ enabled: true, embedded: true, createdAt: new Date(2026, 11, 10, 7, 30) })).toBe("");
    expect(runningUpdate({ enabled: false, embedded: false, createdAt: null })).toBe("");
    expect(runningUpdate({ enabled: true, embedded: false, createdAt: null })).toBe("");
  });
});
