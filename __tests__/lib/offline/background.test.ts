import AsyncStorage from "@react-native-async-storage/async-storage";
import { BackgroundTaskResult, registerTaskAsync, unregisterTaskAsync } from "expo-background-task";
import { defineTask, isTaskRegisteredAsync } from "expo-task-manager";

import { offlineFor } from "../../../hooks/use-offline";
import { defineOfflineDelivery, deliverEverywhere, keepDeliveryScheduled, OFFLINE_DELIVERY_TASK } from "../../../lib/offline/background";
import { QUEUE_SCHEMA, type QueuedMark } from "../../../lib/offline/queue";
import { deliverQueue } from "../../../lib/offline/remote";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-background-task", () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  registerTaskAsync: jest.fn(() => Promise.resolve()),
  unregisterTaskAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-task-manager", () => ({ defineTask: jest.fn(), isTaskRegisteredAsync: jest.fn(() => Promise.resolve(false)) }));
jest.mock("../../../lib/offline/remote", () => ({ fetchTickets: jest.fn(), deliverQueue: jest.fn() }));

function mark(seq: number, state: QueuedMark["state"] = "queued"): QueuedMark {
  return {
    schema: QUEUE_SCHEMA,
    seq,
    employeeId: "e-1",
    createdAt: 1,
    item: { seq, type: "start", ticket: "v1.t.mac", center_id: "c", declared_at: 1, agreement_version: 4, signer: "app_key", device_key_id: "k", signature: "s" },
    state,
    reason: state === "kept" ? "wrong_center" : null,
  };
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  jest.mocked(deliverQueue).mockResolvedValue({ notices: [], nextAt: null });
});

describe("deliverEverywhere", () => {
  it("delivers the marks that wait in each company, and none where nothing waits", async () => {
    await offlineFor("alba").commitMark(mark(1), []);
    await offlineFor("brisa").commitMark(mark(1), []);
    await offlineFor("cedro").commitMark(mark(1, "kept"), []);

    expect(await deliverEverywhere(() => 5)).toBe(BackgroundTaskResult.Success);

    const slugs = jest.mocked(deliverQueue).mock.calls.map(([, slug]) => slug).sort();
    expect(slugs).toEqual(["alba", "brisa"]);
  });

  it("tries every company even when one fails, and says it failed", async () => {
    await offlineFor("alba").commitMark(mark(1), []);
    await offlineFor("brisa").commitMark(mark(1), []);
    jest.mocked(deliverQueue).mockRejectedValueOnce(new Error("boom"));

    expect(await deliverEverywhere(() => 5)).toBe(BackgroundTaskResult.Failed);
    expect(deliverQueue).toHaveBeenCalledTimes(2);
  });

  it("does nothing when no mark waits", async () => {
    expect(await deliverEverywhere(() => 5)).toBe(BackgroundTaskResult.Success);
    expect(deliverQueue).not.toHaveBeenCalled();
  });
});

describe("keepDeliveryScheduled", () => {
  it("asks the system to wake the app while a mark waits", async () => {
    await keepDeliveryScheduled(true);

    expect(registerTaskAsync).toHaveBeenCalledWith(OFFLINE_DELIVERY_TASK, { minimumInterval: 15 });
  });

  it("does not ask twice", async () => {
    jest.mocked(isTaskRegisteredAsync).mockResolvedValue(true);

    await keepDeliveryScheduled(true);

    expect(registerTaskAsync).not.toHaveBeenCalled();
  });

  it("stops waking the app once nothing waits", async () => {
    jest.mocked(isTaskRegisteredAsync).mockResolvedValue(true);

    await keepDeliveryScheduled(false);

    expect(unregisterTaskAsync).toHaveBeenCalledWith(OFFLINE_DELIVERY_TASK);
  });

  it("never fails the app when the system refuses", async () => {
    jest.mocked(isTaskRegisteredAsync).mockResolvedValue(false);
    jest.mocked(registerTaskAsync).mockRejectedValueOnce(new Error("Background tasks are not available"));

    await expect(keepDeliveryScheduled(true)).resolves.toBeUndefined();
  });
});

describe("defineOfflineDelivery", () => {
  it("defines the task that delivers", async () => {
    defineOfflineDelivery();

    expect(defineTask).toHaveBeenCalledWith(OFFLINE_DELIVERY_TASK, expect.any(Function));
    const task = jest.mocked(defineTask).mock.calls[0]?.[1];
    await offlineFor("alba").commitMark(mark(1), []);
    await task?.({ data: {}, error: null, executionInfo: { eventId: "e", taskName: OFFLINE_DELIVERY_TASK } });
    expect(deliverQueue).toHaveBeenCalledWith(expect.anything(), "alba", expect.any(Function));
  });
});
