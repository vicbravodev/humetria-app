import AsyncStorage from "@react-native-async-storage/async-storage";
import { PermissionStatus } from "expo-modules-core";
import { cancelScheduledNotificationAsync, getPermissionsAsync, requestPermissionsAsync, scheduleNotificationAsync } from "expo-notifications";

import type { Day, DayMark } from "../../lib/day";
import {
  cancelAllReminders,
  cancelRemindersFor,
  MAX_REMINDERS,
  planReminders,
  type Reminder,
  remindersOn,
  setReminders,
  syncReminders,
} from "../../lib/reminders";
import type { UpcomingDay } from "../../lib/upcoming";

jest.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: "date" },
  scheduleNotificationAsync: jest.fn((request: { identifier: string }) => Promise.resolve(request.identifier)),
  cancelScheduledNotificationAsync: jest.fn(() => Promise.resolve()),
  setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
  getPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true, canAskAgain: true })),
}));

const TZ = "America/Mexico_City";
/** Wednesday Dec 9 2026, 08:00 in Mexico City. */
const MORNING = new Date("2026-12-09T14:00:00Z");

function day(marks: DayMark[], schedule: Day["schedule"] = { start: "09:00", minutes: 480 }): Day {
  return { center: "CEDIS", timezone: TZ, schedule, marks, next: [] };
}

function mark(type: DayMark["type"], at: string): DayMark {
  return { type, time: "", at };
}

/** A working day of 09:00 to 17:00 in Mexico City (UTC-6). */
function workday(date: string): UpcomingDay {
  return { date, off: null, schedule: { startsAt: `${date}T15:00:00Z`, endsAt: `${date}T23:00:00Z` } };
}

const WEEK: UpcomingDay[] = [
  workday("2026-12-09"),
  workday("2026-12-10"),
  workday("2026-12-11"),
  { date: "2026-12-12", off: null, schedule: null },
  { date: "2026-12-13", off: null, schedule: null },
  workday("2026-12-14"),
  workday("2026-12-15"),
];

const ids = (plan: readonly Reminder[]) => plan.map((item) => item.id);
const at = (plan: readonly Reminder[], id: string) => new Date(plan.find((item) => item.id === id)?.at ?? 0).toISOString();

describe("planReminders", () => {
  it("reminds the entry and the exit of today and the next working days, ten minutes before, the nearest first", () => {
    const plan = planReminders(day([]), WEEK, [], MORNING);

    expect(ids(plan)).toEqual([
      "reminder:entry:2026-12-09",
      "reminder:exit_soon:2026-12-09",
      "reminder:entry:2026-12-10",
      "reminder:exit_soon:2026-12-10",
      "reminder:entry:2026-12-11",
      "reminder:exit_soon:2026-12-11",
      "reminder:entry:2026-12-14",
      "reminder:exit_soon:2026-12-14",
      "reminder:entry:2026-12-15",
      "reminder:exit_soon:2026-12-15",
    ]);
    expect(at(plan, "reminder:entry:2026-12-09")).toBe("2026-12-09T14:50:00.000Z");
    expect(at(plan, "reminder:exit_soon:2026-12-09")).toBe("2026-12-09T22:50:00.000Z");
  });

  it("skips the days off, the days without a start time and the days already past", () => {
    const upcoming: UpcomingDay[] = [
      workday("2026-12-08"),
      { date: "2026-12-09", off: "holiday", schedule: null },
      { date: "2026-12-10", off: null, schedule: { startsAt: null, endsAt: null } },
      { date: "2026-12-11", off: "vacation", schedule: null },
      workday("2026-12-14"),
    ];

    expect(ids(planReminders(day([]), upcoming, [], MORNING))).toEqual(["reminder:entry:2026-12-14", "reminder:exit_soon:2026-12-14"]);
  });

  it("puts nothing already past, but the entry of today stays while there is time for it", () => {
    const late = new Date("2026-12-09T14:55:00Z");

    expect(ids(planReminders(day([]), WEEK, [], late)).slice(0, 2)).toEqual(["reminder:exit_soon:2026-12-09", "reminder:entry:2026-12-10"]);
  });

  it("once the entry is marked, reckons the exit from the marks, and a missed exit an hour after it", () => {
    const plan = planReminders(day([mark("start", "2026-12-09T15:30:00Z")]), WEEK, [], new Date("2026-12-09T17:00:00Z"));

    expect(ids(plan).slice(0, 3)).toEqual(["reminder:exit_soon:2026-12-09", "reminder:exit_missed:2026-12-09", "reminder:entry:2026-12-10"]);
    expect(at(plan, "reminder:exit_soon:2026-12-09")).toBe("2026-12-09T23:20:00.000Z");
    expect(at(plan, "reminder:exit_missed:2026-12-09")).toBe("2026-12-10T00:30:00.000Z");
  });

  it("on a lunch, reminds the return when the agreed lunch ends and moves the exit by it", () => {
    const schedule = { start: "09:00", minutes: 480, lunchMinutes: 45, lunchCountedMinutes: 0, lunchRule: "discontinuous" as const };
    const marks = [mark("start", "2026-12-09T15:00:00Z"), mark("break_start", "2026-12-09T19:00:00Z")];
    const plan = planReminders(day(marks, schedule), WEEK, [], new Date("2026-12-09T19:10:00Z"));

    expect(at(plan, "reminder:lunch_return:2026-12-09")).toBe("2026-12-09T19:45:00.000Z");
    expect(at(plan, "reminder:exit_soon:2026-12-09")).toBe("2026-12-09T23:35:00.000Z");
  });

  it("supposes an hour of lunch where RH did not set one", () => {
    const marks = [mark("start", "2026-12-09T15:00:00Z"), mark("break_start", "2026-12-09T19:00:00Z")];
    const plan = planReminders(day(marks), WEEK, [], new Date("2026-12-09T19:10:00Z"));

    expect(at(plan, "reminder:lunch_return:2026-12-09")).toBe("2026-12-09T20:00:00.000Z");
    expect(at(plan, "reminder:exit_soon:2026-12-09")).toBe("2026-12-09T23:50:00.000Z");
  });

  it("moves the exit with a lunch longer than agreed, so no «¿Ya salió?» shows while the person still eats", () => {
    const schedule = { start: "09:00", minutes: 480, lunchMinutes: 60, lunchCountedMinutes: 0, lunchRule: "discontinuous" as const };
    const marks = [mark("start", "2026-12-09T15:00:00Z"), mark("break_start", "2026-12-09T19:00:00Z")];
    const plan = planReminders(day(marks, schedule), [], [], new Date("2026-12-09T21:00:00Z"));

    expect(at(plan, "reminder:exit_soon:2026-12-09")).toBe("2026-12-10T00:50:00.000Z");
    expect(at(plan, "reminder:exit_missed:2026-12-09")).toBe("2026-12-10T02:00:00.000Z");
  });

  it("counts the whole day when the person came back after closing it, as Hoy does", () => {
    const marks = [mark("start", "2026-12-09T14:00:00Z"), mark("end", "2026-12-09T18:00:00Z"), mark("start", "2026-12-09T19:00:00Z")];
    const plan = planReminders(day(marks), [], [], new Date("2026-12-09T20:00:00Z"));

    expect(at(plan, "reminder:exit_soon:2026-12-09")).toBe("2026-12-09T22:50:00.000Z");
  });

  it("counts the part of a continuous lunch the law counts, as Hoy does", () => {
    const schedule = { start: "09:00", minutes: 510, lunchMinutes: 60, lunchCountedMinutes: 30, lunchRule: "continuous" as const };
    const before = planReminders(day([mark("start", "2026-12-09T15:00:00Z")], schedule), [], [], new Date("2026-12-09T17:00:00Z"));
    const after = planReminders(
      day([mark("start", "2026-12-09T15:00:00Z"), mark("break_start", "2026-12-09T20:00:00Z"), mark("break_end", "2026-12-09T21:00:00Z")], schedule),
      [],
      [],
      new Date("2026-12-09T21:30:00Z"),
    );

    expect(at(before, "reminder:exit_soon:2026-12-09")).toBe("2026-12-09T23:50:00.000Z");
    expect(at(after, "reminder:exit_soon:2026-12-09")).toBe("2026-12-09T23:50:00.000Z");
  });

  it("reminds nothing of a day already closed", () => {
    const marks = [mark("start", "2026-12-09T15:00:00Z"), mark("end", "2026-12-09T23:00:00Z")];

    expect(ids(planReminders(day(marks), WEEK, [], new Date("2026-12-09T23:05:00Z"))).slice(0, 1)).toEqual(["reminder:entry:2026-12-10"]);
  });

  it("keeps a night shift started yesterday under its own date, and still reminds today's entry", () => {
    const marks = [mark("start", "2026-12-09T04:00:00Z")];
    const plan = planReminders(day(marks), WEEK, [], new Date("2026-12-09T08:00:00Z"));

    expect(at(plan, "reminder:exit_soon:2026-12-08")).toBe("2026-12-09T11:50:00.000Z");
    expect(at(plan, "reminder:exit_missed:2026-12-08")).toBe("2026-12-09T13:00:00.000Z");
    expect(ids(plan)).toContain("reminder:entry:2026-12-09");
  });

  it("counts the marks kept in the phone without a connection", () => {
    const plan = planReminders(day([]), WEEK, [{ type: "start", at: Date.parse("2026-12-09T15:00:00Z") }], new Date("2026-12-09T15:05:00Z"));

    expect(ids(plan)).not.toContain("reminder:entry:2026-12-09");
    expect(at(plan, "reminder:exit_soon:2026-12-09")).toBe("2026-12-09T22:50:00.000Z");
  });

  it("keeps a missed exit already past: it shows once the phone puts it", () => {
    const plan = planReminders(day([mark("start", "2026-12-09T15:00:00Z")]), [], [], new Date("2026-12-10T02:00:00Z"));

    expect(ids(plan)).toEqual(["reminder:exit_missed:2026-12-09"]);
  });

  it("reminds today from the marks alone when the next days could not be read", () => {
    expect(ids(planReminders(day([mark("start", "2026-12-09T15:00:00Z")]), null, [], new Date("2026-12-09T17:00:00Z")))).toEqual([
      "reminder:exit_soon:2026-12-09",
      "reminder:exit_missed:2026-12-09",
    ]);
  });

  it("reminds nothing without a day, and no exit without a schedule", () => {
    expect(planReminders(null, WEEK, [], MORNING)).toEqual([]);
    expect(ids(planReminders(day([mark("start", "2026-12-09T15:00:00Z")], null), null, [], new Date("2026-12-09T17:00:00Z")))).toEqual([]);
  });

  it(`takes at most ${String(MAX_REMINDERS)}, the nearest`, () => {
    const many = Array.from({ length: 40 }, (_, index) => workday(new Date(Date.UTC(2026, 11, 9 + index)).toISOString().slice(0, 10)));
    const plan = planReminders(day([]), many, [], MORNING);

    expect(plan).toHaveLength(MAX_REMINDERS);
    expect(plan.at(-1)?.id).toBe("reminder:exit_soon:2027-01-01");
  });
});

const NOW = Date.parse("2026-12-09T14:00:00Z");

function item(kind: Reminder["kind"], date: string, iso: string): Reminder {
  return { id: `reminder:${kind}:${date}`, kind, at: Date.parse(iso) };
}

const ENTRY = item("entry", "2026-12-09", "2026-12-09T14:50:00Z");
const EXIT = item("exit_soon", "2026-12-09", "2026-12-09T22:50:00Z");
const TOMORROW = item("entry", "2026-12-10", "2026-12-10T14:50:00Z");

function scheduledIds(): string[] {
  return jest.mocked(scheduleNotificationAsync).mock.calls.map(([request]) => request.identifier ?? "");
}

describe("syncReminders", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  it("puts each reminder with its words and where a tap goes", async () => {
    await syncReminders([ENTRY, EXIT], NOW);

    expect(scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: "reminder:entry:2026-12-09",
      content: { title: "Ya casi es su hora de entrada", body: "Recuerde marcar su entrada.", data: { url: "humetria://mark?type=start" } },
      trigger: { type: "date", date: new Date("2026-12-09T14:50:00Z"), channelId: "reminders" },
    });
    expect(scheduledIds()).toEqual(["reminder:entry:2026-12-09", "reminder:exit_soon:2026-12-09"]);
  });

  it("touches nothing when the plan did not change", async () => {
    await syncReminders([ENTRY, EXIT], NOW);
    jest.clearAllMocks();

    await syncReminders([ENTRY, EXIT], NOW + 60_000);

    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(ENTRY.id);
  });

  it("puts again the one whose time moved and takes away the one no longer planned", async () => {
    await syncReminders([ENTRY, EXIT], NOW);
    jest.clearAllMocks();

    const moved = { ...EXIT, at: Date.parse("2026-12-09T23:20:00Z") };
    await syncReminders([moved, TOMORROW], NOW);

    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith(ENTRY.id);
    expect(cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(EXIT.id);
    expect(scheduledIds()).toEqual([EXIT.id, TOMORROW.id]);
  });

  it("always takes away the exit reminder of the app before this one", async () => {
    await syncReminders([], NOW);

    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith("exit-reminder");
  });

  it("puts a missed exit already past a minute later, and leaves out any other too close to show", async () => {
    const missed = item("exit_missed", "2026-12-08", "2026-12-09T06:00:00Z");
    const close = item("entry", "2026-12-09", "2026-12-09T14:00:10Z");

    await syncReminders([missed, close], NOW);

    expect(scheduledIds()).toEqual([missed.id]);
    expect(jest.mocked(scheduleNotificationAsync).mock.calls[0]?.[0].trigger).toEqual({ type: "date", date: new Date(NOW + 60_000), channelId: "reminders" });
  });

  it("leaves alone a reminder already put that is about to show", async () => {
    await syncReminders([ENTRY, EXIT], NOW);
    jest.clearAllMocks();

    await syncReminders([ENTRY, EXIT], ENTRY.at - 10_000);

    expect(cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(ENTRY.id);
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("asks for notifications once while the app runs: Android lets it ask again and again", async () => {
    jest.mocked(getPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true, expires: "never", status: PermissionStatus.UNDETERMINED });
    jest.mocked(requestPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true, expires: "never", status: PermissionStatus.DENIED });

    await syncReminders([ENTRY], NOW);
    await syncReminders([ENTRY], NOW);

    expect(requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
    jest.mocked(getPermissionsAsync).mockResolvedValue({ granted: true, canAskAgain: true, expires: "never", status: PermissionStatus.GRANTED });
  });

  it("leaves nothing on the phone when the session ends while a sync is still putting reminders", async () => {
    await Promise.all([syncReminders([ENTRY], NOW), cancelAllReminders()]);

    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith(ENTRY.id);
    expect(await AsyncStorage.getItem("humetria-reminders/plan")).toBeNull();
  });

  it("keeps what each sync put when two run at once", async () => {
    await Promise.all([syncReminders([ENTRY], NOW), syncReminders([ENTRY, TOMORROW], NOW)]);
    jest.clearAllMocks();

    await cancelAllReminders();

    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith(ENTRY.id);
    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith(TOMORROW.id);
  });

  it("keeps the others when one fails, and tries it again the next time", async () => {
    jest.mocked(scheduleNotificationAsync).mockRejectedValueOnce(new Error("full"));

    await syncReminders([ENTRY, EXIT], NOW);
    jest.clearAllMocks();
    await syncReminders([ENTRY, EXIT], NOW);

    expect(scheduledIds()).toEqual([ENTRY.id]);
  });

  it("puts nothing when the person did not allow notifications", async () => {
    jest.mocked(getPermissionsAsync).mockResolvedValueOnce({ granted: false, canAskAgain: false, expires: "never", status: PermissionStatus.DENIED });

    await syncReminders([ENTRY], NOW);

    expect(requestPermissionsAsync).not.toHaveBeenCalled();
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("puts nothing and takes all away once the person turned them off", async () => {
    await syncReminders([ENTRY, EXIT], NOW);
    jest.clearAllMocks();

    await setReminders(false);
    await syncReminders([ENTRY, EXIT], NOW);

    expect(await remindersOn()).toBe(false);
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith(ENTRY.id);
    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith(EXIT.id);
  });

  it("is on until the person turns it off, and on again when they turn it on", async () => {
    expect(await remindersOn()).toBe(true);

    await setReminders(false);
    await setReminders(true);

    expect(await remindersOn()).toBe(true);
  });

  it("never fails the screen when the system refuses", async () => {
    jest.mocked(getPermissionsAsync).mockRejectedValueOnce(new Error("no"));

    await expect(syncReminders([ENTRY], NOW)).resolves.toBeUndefined();
  });
});

describe("cancelRemindersFor", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    await syncReminders([ENTRY, EXIT, item("exit_missed", "2026-12-09", "2026-12-09T23:50:00Z"), TOMORROW, item("exit_soon", "2026-12-10", "2026-12-10T22:50:00Z")], NOW);
    jest.clearAllMocks();
  });

  it("takes away today's exit reminders when the exit is marked, and leaves tomorrow's", async () => {
    await cancelRemindersFor("end", Date.parse("2026-12-09T22:00:00Z"));

    expect(jest.mocked(cancelScheduledNotificationAsync).mock.calls.map(([id]) => id)).toEqual(["reminder:exit_soon:2026-12-09", "reminder:exit_missed:2026-12-09"]);
  });

  it("takes away today's entry reminder when the entry is marked, and the next sync does not put it again", async () => {
    await cancelRemindersFor("start", Date.parse("2026-12-09T14:45:00Z"));
    await syncReminders([EXIT, TOMORROW], Date.parse("2026-12-09T14:45:00Z"));

    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith(ENTRY.id);
    expect(cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(TOMORROW.id);
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("takes away the return from lunch too when the person ends the day from the lunch", async () => {
    await syncReminders([item("lunch_return", "2026-12-09", "2026-12-09T20:00:00Z")], NOW);
    jest.clearAllMocks();

    await cancelRemindersFor("end", Date.parse("2026-12-09T19:30:00Z"));

    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith("reminder:lunch_return:2026-12-09");
  });

  it("leaves tomorrow's entry when the person comes back to work in the afternoon", async () => {
    await cancelRemindersFor("start", Date.parse("2026-12-09T21:00:00Z"));

    expect(cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(TOMORROW.id);
  });

  it("takes away nothing for a lunch that starts", async () => {
    await cancelRemindersFor("break_start", NOW);

    expect(cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  });
});

describe("cancelAllReminders", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("takes every reminder off the phone and forgets them", async () => {
    await syncReminders([ENTRY, TOMORROW], NOW);
    jest.clearAllMocks();

    await cancelAllReminders();
    await syncReminders([ENTRY], NOW);

    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith(TOMORROW.id);
    expect(cancelScheduledNotificationAsync).toHaveBeenCalledWith("exit-reminder");
    expect(scheduledIds()).toEqual([ENTRY.id]);
  });
});
