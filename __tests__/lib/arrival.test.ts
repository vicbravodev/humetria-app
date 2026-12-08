import AsyncStorage from "@react-native-async-storage/async-storage";
import { GeofencingEventType, hasStartedGeofencingAsync, requestBackgroundPermissionsAsync, requestForegroundPermissionsAsync, startGeofencingAsync, stopGeofencingAsync } from "expo-location";
import { PermissionStatus } from "expo-modules-core";
import { scheduleNotificationAsync } from "expo-notifications";
import { defineTask } from "expo-task-manager";

import { ARRIVAL_TASK, arrivalOn, defineArrivalReminder, refreshArrival, turnArrival } from "../../lib/arrival";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-location", () => ({
  GeofencingEventType: { Enter: 1, Exit: 2 },
  requestForegroundPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true })),
  requestBackgroundPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true })),
  startGeofencingAsync: jest.fn(() => Promise.resolve()),
  stopGeofencingAsync: jest.fn(() => Promise.resolve()),
  hasStartedGeofencingAsync: jest.fn(() => Promise.resolve(false)),
}));
jest.mock("expo-notifications", () => ({
  scheduleNotificationAsync: jest.fn(() => Promise.resolve("arrival")),
  getPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true, canAskAgain: true })),
}));
jest.mock("expo-task-manager", () => ({ defineTask: jest.fn() }));

const ZONES = [{ latitude: 19.4326, longitude: -99.1332, radius: 50 }];

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe("turnArrival", () => {
  it("watches the zones of the center once the person allows the location always", async () => {
    expect(await turnArrival("alba", true, ZONES)).toBe("on");

    expect(requestForegroundPermissionsAsync).toHaveBeenCalled();
    expect(requestBackgroundPermissionsAsync).toHaveBeenCalled();
    expect(startGeofencingAsync).toHaveBeenCalledWith(ARRIVAL_TASK, [{ identifier: "zone-0", latitude: 19.4326, longitude: -99.1332, radius: 100, notifyOnEnter: true, notifyOnExit: false }]);
    expect(await arrivalOn("alba")).toBe(true);
  });

  it("stays off when the person does not allow the location always", async () => {
    jest.mocked(requestBackgroundPermissionsAsync).mockResolvedValueOnce({ granted: false, status: PermissionStatus.DENIED, canAskAgain: true, expires: "never" });

    expect(await turnArrival("alba", true, ZONES)).toBe("denied");
    expect(startGeofencingAsync).not.toHaveBeenCalled();
    expect(await arrivalOn("alba")).toBe(false);
  });

  it("says there is nothing to watch when the center has no zones", async () => {
    expect(await turnArrival("alba", true, [])).toBe("no_zones");
    expect(startGeofencingAsync).not.toHaveBeenCalled();
  });

  it("stops watching when the person turns it off", async () => {
    await turnArrival("alba", true, ZONES);
    jest.mocked(hasStartedGeofencingAsync).mockResolvedValueOnce(true);

    expect(await turnArrival("alba", false, ZONES)).toBe("off");
    expect(stopGeofencingAsync).toHaveBeenCalledWith(ARRIVAL_TASK);
    expect(await arrivalOn("alba")).toBe(false);
  });
});

describe("refreshArrival", () => {
  it("watches the zones as the center has them now, only when the person turned it on", async () => {
    await refreshArrival("alba", ZONES);
    expect(startGeofencingAsync).not.toHaveBeenCalled();

    await turnArrival("alba", true, ZONES);
    jest.mocked(startGeofencingAsync).mockClear();
    await refreshArrival("alba", [{ latitude: 20, longitude: -100, radius: 300 }]);
    expect(startGeofencingAsync).toHaveBeenCalledWith(ARRIVAL_TASK, [{ identifier: "zone-0", latitude: 20, longitude: -100, radius: 300, notifyOnEnter: true, notifyOnExit: false }]);
  });

  it("never fails Marcar when the system refuses", async () => {
    await turnArrival("alba", true, ZONES);
    jest.mocked(startGeofencingAsync).mockRejectedValueOnce(new Error("no"));

    await expect(refreshArrival("alba", ZONES)).resolves.toBeUndefined();
  });
});

describe("defineArrivalReminder", () => {
  async function arrive(eventType: number, today = "2026-12-08T15:00:00Z") {
    jest.spyOn(Date, "now").mockReturnValue(Date.parse(today));
    const task = jest.mocked(defineTask).mock.calls[0]?.[1];
    await task?.({ data: { eventType, region: { identifier: "zone-0" } }, error: null, executionInfo: { eventId: "e", taskName: ARRIVAL_TASK } });
  }

  beforeEach(() => {
    defineArrivalReminder();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("reminds to mark the start on arriving, once a day", async () => {
    await arrive(GeofencingEventType.Enter);
    await arrive(GeofencingEventType.Enter, "2026-12-08T19:00:00Z");

    expect(scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: "arrival",
      content: { title: "¿Ya llegó?", body: "Marque su entrada en Humetría.", data: { url: "humetria://mark?type=start" } },
      trigger: null,
    });

    await arrive(GeofencingEventType.Enter, "2026-12-09T15:00:00Z");
    expect(scheduleNotificationAsync).toHaveBeenCalledTimes(2);
  });

  it("says nothing on leaving", async () => {
    await arrive(GeofencingEventType.Exit);

    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});
