import { cancelScheduledNotificationAsync, getPermissionsAsync, requestPermissionsAsync, scheduleNotificationAsync } from "expo-notifications";
import { PermissionStatus } from "expo-modules-core";

import type { Day, DayMark } from "../../lib/day";
import { EXIT_REMINDER_ID, exitReminderAt, syncExitReminder } from "../../lib/exit-reminder";

jest.mock("expo-notifications", () => ({
  SchedulableTriggerInputTypes: { DATE: "date" },
  scheduleNotificationAsync: jest.fn(() => Promise.resolve("exit-reminder")),
  cancelScheduledNotificationAsync: jest.fn(() => Promise.resolve()),
  getPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true, canAskAgain: true })),
}));

function day(marks: Day["marks"], minutes: number | null = 480): Day {
  return { center: "CEDIS", timezone: "America/Mexico_City", schedule: minutes === null ? null : { start: "09:00", minutes }, marks, next: [] };
}

const START: DayMark = { type: "start", time: "09:00", at: "2026-12-08T15:00:00Z" };

describe("exitReminderAt", () => {
  it("is an hour after the planned day is worked, while the person works", () => {
    expect(exitReminderAt(day([START]), new Date("2026-12-08T17:00:00Z"))?.toISOString()).toBe("2026-12-09T00:00:00.000Z");
  });

  it("counts the lunch: it moves the reminder by the time of the break", () => {
    const marks: Day["marks"] = [START, { type: "break_start", time: "14:00", at: "2026-12-08T20:00:00Z" }, { type: "break_end", time: "15:00", at: "2026-12-08T21:00:00Z" }];

    expect(exitReminderAt(day(marks), new Date("2026-12-08T22:00:00Z"))?.toISOString()).toBe("2026-12-09T01:00:00.000Z");
  });

  it("supposes an hour of lunch while the person is on it", () => {
    const marks: Day["marks"] = [START, { type: "break_start", time: "14:00", at: "2026-12-08T20:00:00Z" }];

    expect(exitReminderAt(day(marks), new Date("2026-12-08T20:30:00Z"))?.toISOString()).toBe("2026-12-09T01:00:00.000Z");
  });

  it("is never in the past: once late, it is a minute away", () => {
    expect(exitReminderAt(day([START]), new Date("2026-12-09T02:00:00Z"))?.toISOString()).toBe("2026-12-09T02:01:00.000Z");
  });

  it("is none before the start, after the exit or without a schedule", () => {
    const now = new Date("2026-12-08T17:00:00Z");
    expect(exitReminderAt(day([]), now)).toBeNull();
    expect(exitReminderAt(day([START, { type: "end", time: "18:00", at: "2026-12-09T00:00:00Z" }]), now)).toBeNull();
    expect(exitReminderAt(day([START], null), now)).toBeNull();
    expect(exitReminderAt(null, now)).toBeNull();
  });
});

describe("syncExitReminder", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("replaces the reminder with one at its new time", async () => {
    await syncExitReminder(day([START]), new Date("2026-12-08T17:00:00Z"));

    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith(EXIT_REMINDER_ID);
    expect(scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: EXIT_REMINDER_ID,
      content: { title: "¿Ya salió?", body: "No ha marcado su salida. Márquela o corrija su día en Mi semana.", data: { url: "/" } },
      trigger: { type: "date", date: new Date("2026-12-09T00:00:00Z"), channelId: "reminders" },
    });
  });

  it("only takes it away once the day is closed", async () => {
    await syncExitReminder(day([START, { type: "end", time: "18:00", at: "2026-12-09T00:00:00Z" }]), new Date("2026-12-09T00:01:00Z"));

    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith(EXIT_REMINDER_ID);
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("asks for notifications once, and schedules nothing when the person said no", async () => {
    jest.mocked(getPermissionsAsync).mockResolvedValueOnce({ granted: false, canAskAgain: true, expires: "never", status: PermissionStatus.UNDETERMINED });
    jest.mocked(requestPermissionsAsync).mockResolvedValueOnce({ granted: false, canAskAgain: false, expires: "never", status: PermissionStatus.DENIED });

    await syncExitReminder(day([START]), new Date("2026-12-08T17:00:00Z"));

    expect(requestPermissionsAsync).toHaveBeenCalled();
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("never fails the screen when the system refuses", async () => {
    jest.mocked(scheduleNotificationAsync).mockRejectedValueOnce(new Error("no"));

    await expect(syncExitReminder(day([START]), new Date("2026-12-08T17:00:00Z"))).resolves.toBeUndefined();
  });
});
