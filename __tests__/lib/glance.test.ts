import { dismissNotificationAsync, scheduleNotificationAsync } from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import type { Day, DayMark } from "../../lib/day";
import type { HomeCompany } from "../../types/worker";
import { DAY_ONGOING_ID, dayGlance, extensionsOn, syncGlances } from "../../lib/glance";
import { liveDayChoice } from "../../lib/live-day";
import { syncQuickActions } from "../../lib/quick-actions";
import DayActivity from "../../widgets/day-activity";
import { AndroidGlance } from "../../modules/android-glance";
import DayWidget from "../../widgets/day-widget";

jest.mock("expo-notifications", () => ({
  AndroidImportance: { LOW: 2 },
  scheduleNotificationAsync: jest.fn(() => Promise.resolve("day-ongoing")),
  dismissNotificationAsync: jest.fn(() => Promise.resolve()),
  setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
}));
jest.mock("../../lib/live-day", () => ({ liveDayChoice: jest.fn(() => Promise.resolve("on")) }));
jest.mock("../../lib/quick-actions", () => ({ syncQuickActions: jest.fn(() => Promise.resolve()) }));
jest.mock("../../widgets/day-widget", () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock("../../modules/android-glance", () => ({ AndroidGlance: { show: jest.fn(), liveUpdates: jest.fn(() => false), showLive: jest.fn(), hideLive: jest.fn() } }));
jest.mock("../../widgets/day-activity", () => ({ __esModule: true, default: { start: jest.fn(), getInstances: jest.fn(() => []) } }));

const START: DayMark = { type: "start", time: "09:02", at: "2026-12-08T15:02:00Z" };
const NOW = new Date("2026-12-08T17:00:00Z");

function day(marks: DayMark[], next: Day["next"]): Day {
  return { center: "CEDIS", timezone: "America/Mexico_City", schedule: { start: "09:00", minutes: 480 }, marks, next };
}

const ALBA: HomeCompany = {
  name: "Alba del Bajío",
  initials: "AB",
  logo: null,
  logoDark: null,
  colors: {
    light: { primary: "#1F4FA3", onPrimary: "#FFFFFF", soft: "#E4EBF7" },
    dark: { primary: "#9DB8F0", onPrimary: "#0B1A33", soft: "#1A2A47" },
    band: { color: "#1F4FA3", onColor: "#FFFFFF" },
  },
};

const BREAK_START: DayMark = { type: "break_start", time: "14:00", at: "2026-12-08T20:00:00Z" };

describe("dayGlance", () => {
  // Victor, 2026-12-08: a tap on the Live Activity marked straight away; a tap by mistake must never record a mark.
  it("says the state, when it began and the probable next step, and a tap only opens Hoy", () => {
    expect(dayGlance(day([START], ["break_start", "end"]), NOW, ALBA)).toEqual(
      expect.objectContaining({
        state: "working",
        title: "Está trabajando",
        detail: "Entró a las 9:02",
        next: "Salir a comer",
        url: "humetria://",
        markUrl: "humetria://mark?type=break_start",
      }),
    );
  });

  // Victor approved the glances of the canvas (2026-12-08): the company's color and initials, the time and the arc of Hoy.
  it("dresses the glance in the company: its name, initials, band and the soft tone that reads on black", () => {
    expect(dayGlance(day([START], ["break_start", "end"]), NOW, ALBA)).toEqual(
      expect.objectContaining({ company: "Alba del Bajío", initials: "AB", band: "#1F4FA3", onBand: "#FFFFFF", soft: "#9DB8F0" }),
    );
  });

  it("looks like Humetría without a company", () => {
    expect(dayGlance(day([START], ["break_start", "end"]), NOW, null)).toEqual(
      expect.objectContaining({ company: "Humetría", initials: "H", band: "#0B7A6F", onBand: "#FFFFFF" }),
    );
  });

  it("counts the time worked from the moment that makes the timer right, and fills the arc with it", () => {
    const glance = dayGlance(day([START], ["break_start", "end"]), NOW, ALBA);
    expect(glance).toEqual(expect.objectContaining({ status: "Trabajando", since: "desde las 9:02", worked: "1:58", timerFrom: "2026-12-08T15:02:00.000Z" }));
    expect(glance.share).toBeCloseTo(118 / 480, 3);
  });

  it("after the lunch, starts the timer earlier by the hours already worked, so it shows the whole day", () => {
    const back: DayMark = { type: "break_end", time: "15:00", at: "2026-12-08T21:00:00Z" };
    const glance = dayGlance(day([START, BREAK_START, back], ["end"]), new Date("2026-12-08T22:00:00Z"), ALBA);
    // 4:58 before the lunch: the timer starts 4:58 before the return.
    expect(glance.timerFrom).toBe("2026-12-08T16:02:00.000Z");
    expect(glance.worked).toBe("5:58");
  });

  it("during the lunch, times the lunch from its start", () => {
    const glance = dayGlance(day([START, BREAK_START], ["break_end", "end"]), new Date("2026-12-08T20:24:00Z"), ALBA);
    expect(glance).toEqual(expect.objectContaining({ status: "En comida", since: "desde las 14:00", timerFrom: "2026-12-08T20:00:00.000Z" }));
  });

  it("lists the four marks of the day: the ones taken with their time, the next one, and what is left", () => {
    expect(dayGlance(day([START], ["break_start", "end"]), NOW, ALBA).steps).toEqual([
      { name: "Entrada", time: "9:02", kind: "done", gap: "" },
      { name: "Comida", time: "", kind: "next", gap: "" },
      { name: "Regreso", time: "", kind: "todo", gap: "" },
      { name: "Salida", time: "", kind: "todo", gap: "" },
    ]);
  });

  // Victor, 2026-12-08: the marks of the island had no line between them, nor the time from one to the next.
  it("says how long each stretch lasted, from the mark before it", () => {
    const lunch: DayMark = { type: "break_start", time: "09:04", at: "2026-12-08T15:04:00Z" };
    const back: DayMark = { type: "break_end", time: "10:10", at: "2026-12-08T16:10:00Z" };
    const steps = dayGlance(day([START, lunch, back], ["end"]), NOW, ALBA).steps;
    expect(steps.map((step) => step.gap)).toEqual(["", "2 min", "1 h 06", ""]);
  });

  // The track of the h drawn over the band: one solid tone, since dots that overlap with transparency look beaded.
  it("gives the h a solid track over the band", () => {
    expect(dayGlance(day([START], ["break_start", "end"]), NOW, ALBA).bandTrack).toBe("#5e80bd");
  });

  it("gives the island the company's soft tone halfway into black, for the stretch that is running", () => {
    expect(dayGlance(day([START], ["break_start", "end"]), NOW, ALBA).softDim).toBe("#4f5c78");
  });

  it("opens Hoy when there is no step, and says nothing of a day without marks", () => {
    expect(dayGlance(null, NOW, ALBA)).toEqual(
      expect.objectContaining({ state: "none", title: "Hoy no tiene marcas por hacer", next: "", url: "humetria://", markUrl: "", timerFrom: "", status: "" }),
    );
  });

  it("keeps when the last mark was taken: a new mark gives the lock screen a fresh Live Activity", () => {
    expect(dayGlance(day([START, BREAK_START], ["break_end", "end"]), NOW, ALBA).markedAt).toBe("2026-12-08T20:00:00.000Z");
    expect(dayGlance(null, NOW, ALBA).markedAt).toBe("");
  });

  it("never carries a null, which iOS cannot keep for the widget and closes the app", () => {
    const finished = day([START, { type: "end", time: "18:00", at: "2026-12-09T00:00:00Z" }], []);
    for (const glance of [dayGlance(null, NOW, null), dayGlance(finished, NOW, ALBA), dayGlance(day([START], ["break_start", "end"]), NOW, ALBA)]) {
      expect(JSON.stringify(glance)).not.toContain("null");
    }
  });
});

describe("syncGlances", () => {
  const original = Platform.OS;

  afterEach(async () => {
    Platform.OS = original;
    jest.clearAllMocks();
    jest.mocked(DayActivity.getInstances).mockReturnValue([]);
    await AsyncStorage.clear();
  });

  it("puts the day on the widget and its next step on the icon", async () => {
    const glance = dayGlance(day([START], ["break_start", "end"]), NOW);

    await syncGlances(glance);

    expect(DayWidget.show).toHaveBeenCalledWith(glance);
    expect(syncQuickActions).toHaveBeenCalledWith(glance);
  });

  // iOS ends a Live Activity 8 hours after it starts and leaves it on the locked screen, frozen, up to 4 more: a day of 8:00 to
  // 16:55 kept «Siguiente: marcar salida» after the exit (Victor, 2026-12-10). Each mark starts a fresh one, and it is marked
  // stale 8 hours after the mark, when iOS stops it, so it never says something old as if it were live.
  it("starts the Live Activity when the day opens, stale when iOS would stop it", async () => {
    Platform.OS = "ios";
    const working = dayGlance(day([START], ["break_start", "end"]), NOW);

    await syncGlances(working);

    expect(DayActivity.start).toHaveBeenCalledWith(working, working.url, new Date("2026-12-08T23:02:00Z"));
  });

  it("updates the same Live Activity while no mark is taken", async () => {
    Platform.OS = "ios";
    const working = dayGlance(day([START], ["break_start", "end"]), NOW);
    await syncGlances(working);
    const update = jest.fn(() => Promise.resolve());
    const end = jest.fn(() => Promise.resolve());
    jest.mocked(DayActivity.getInstances).mockReturnValue([{ update, end }]);

    await syncGlances(working);

    expect(update).toHaveBeenCalledWith(working, new Date("2026-12-08T23:02:00Z"));
    expect(end).not.toHaveBeenCalled();
    expect(DayActivity.start).toHaveBeenCalledTimes(1);
  });

  it("starts a fresh Live Activity at each mark, ending the one before at once", async () => {
    Platform.OS = "ios";
    await syncGlances(dayGlance(day([START], ["break_start", "end"]), NOW));
    const end = jest.fn(() => Promise.resolve());
    jest.mocked(DayActivity.getInstances).mockReturnValue([{ update: jest.fn(), end }]);
    const lunch = dayGlance(day([START, BREAK_START], ["break_end", "end"]), NOW);

    await syncGlances(lunch);

    expect(end).toHaveBeenCalledWith("immediate");
    expect(DayActivity.start).toHaveBeenLastCalledWith(lunch, lunch.url, new Date("2026-12-09T04:00:00Z"));
  });

  it("starts a fresh Live Activity when it cannot tell which mark the one on screen follows", async () => {
    Platform.OS = "ios";
    const end = jest.fn(() => Promise.resolve());
    jest.mocked(DayActivity.getInstances).mockReturnValue([{ update: jest.fn(), end }]);

    await syncGlances(dayGlance(day([START], ["break_start", "end"]), NOW));

    expect(end).toHaveBeenCalledWith("immediate");
    expect(DayActivity.start).toHaveBeenCalled();
  });

  it("keeps a single Live Activity, ending one left over", async () => {
    Platform.OS = "ios";
    const working = dayGlance(day([START], ["break_start", "end"]), NOW);
    await syncGlances(working);
    const update = jest.fn(() => Promise.resolve());
    const end = jest.fn(() => Promise.resolve());
    jest.mocked(DayActivity.getInstances).mockReturnValue([{ update, end: jest.fn() }, { update: jest.fn(), end }]);

    await syncGlances(working);

    expect(update).toHaveBeenCalled();
    expect(end).toHaveBeenCalledWith("immediate");
  });

  it("shows no widget nor Live Activity where the build cannot share them, and ends any left (a free signature)", async () => {
    Platform.OS = "ios";
    const end = jest.fn(() => Promise.resolve());
    jest.mocked(DayActivity.getInstances).mockReturnValue([{ update: jest.fn(), end }]);

    await syncGlances(dayGlance(day([START], ["break_start", "end"]), NOW), false);

    expect(end).toHaveBeenCalledWith("immediate");
    expect(DayActivity.start).not.toHaveBeenCalled();
    expect(DayWidget.show).not.toHaveBeenCalled();
    expect(syncQuickActions).toHaveBeenCalled();
  });

  it("keeps the Android widget on even where the iOS extensions are off: that switch is of the iPhone's signature", async () => {
    Platform.OS = "android";

    await syncGlances(dayGlance(day([START], ["break_start", "end"]), NOW), false);

    expect(DayWidget.show).toHaveBeenCalled();
  });

  // Victor, 2026-12-10: after the exit the Live Activity still said «Siguiente: marcar salida». It ends saying the day is over,
  // and leaves the locked screen 15 minutes after the exit, not the 4 hours iOS keeps an ended one by default.
  describe("when the day closes", () => {
    const EXIT: DayMark = { type: "end", time: "18:00", at: "2026-12-09T00:00:00Z" };

    afterEach(() => {
      jest.useRealTimers();
    });

    it("ends the Live Activity saying the day is over, and takes it away 15 minutes after the exit", async () => {
      Platform.OS = "ios";
      jest.useFakeTimers({ now: new Date("2026-12-09T00:01:00Z"), doNotFake: ["nextTick", "setImmediate"] });
      const end = jest.fn(() => Promise.resolve());
      jest.mocked(DayActivity.getInstances).mockReturnValue([{ update: jest.fn(), end }]);
      const finished = dayGlance(day([START, EXIT], ["start"]), new Date("2026-12-09T00:01:00Z"));

      await syncGlances(finished);

      expect(finished.status).toBe("Jornada terminada");
      expect(end).toHaveBeenCalledWith({ after: new Date("2026-12-09T00:15:00Z") }, finished);
      expect(DayActivity.start).not.toHaveBeenCalled();
    });

    it("takes it away at once when the app learns of the exit after those 15 minutes", async () => {
      Platform.OS = "ios";
      jest.useFakeTimers({ now: new Date("2026-12-09T02:00:00Z"), doNotFake: ["nextTick", "setImmediate"] });
      const end = jest.fn(() => Promise.resolve());
      jest.mocked(DayActivity.getInstances).mockReturnValue([{ update: jest.fn(), end }]);
      const finished = dayGlance(day([START, EXIT], ["start"]), new Date("2026-12-09T02:00:00Z"));

      await syncGlances(finished);

      expect(end).toHaveBeenCalledWith("immediate", finished);
    });

    it("takes the Android notification away", async () => {
      Platform.OS = "android";

      await syncGlances(dayGlance(day([START, EXIT], ["start"]), NOW));

      expect(dismissNotificationAsync).toHaveBeenCalledWith(DAY_ONGOING_ID);
      expect(scheduleNotificationAsync).not.toHaveBeenCalled();
    });

    it("takes the Android 16 Live Update away", async () => {
      Platform.OS = "android";
      jest.mocked(AndroidGlance?.liveUpdates ?? jest.fn()).mockReturnValue(true);

      await syncGlances(dayGlance(day([START, EXIT], ["start"]), NOW));

      expect(AndroidGlance?.hideLive).toHaveBeenCalled();
      expect(AndroidGlance?.showLive).not.toHaveBeenCalled();
      jest.mocked(AndroidGlance?.liveUpdates ?? jest.fn()).mockReturnValue(false);
    });
  });

  it("takes the Live Activity away at once on a day without marks", async () => {
    Platform.OS = "ios";
    const end = jest.fn(() => Promise.resolve());
    jest.mocked(DayActivity.getInstances).mockReturnValue([{ update: jest.fn(), end }]);

    await syncGlances(dayGlance(null, NOW));

    expect(end).toHaveBeenCalledWith("immediate");
  });

  // Victor, 2026-12-08: other apps ask before showing a Live Activity; here the person turns it on (Cuenta, or the question
  // after the first entry). Until then nothing starts, and one left over ends.
  it("shows no Live Activity until the person turns it on, and ends one left over", async () => {
    Platform.OS = "ios";
    const end = jest.fn(() => Promise.resolve());
    jest.mocked(DayActivity.getInstances).mockReturnValue([{ update: jest.fn(), end }]);
    for (const choice of [null, "off"] as const) {
      jest.mocked(liveDayChoice).mockResolvedValueOnce(choice);
      await syncGlances(dayGlance(day([START], ["break_start", "end"]), NOW));
    }

    expect(DayActivity.start).not.toHaveBeenCalled();
    expect(end).toHaveBeenCalledTimes(2);
    expect(end).toHaveBeenCalledWith("immediate");
    expect(DayWidget.show).toHaveBeenCalled();
  });

  it("keeps no ongoing notification on Android until the person turns it on", async () => {
    Platform.OS = "android";
    jest.mocked(liveDayChoice).mockResolvedValueOnce(null);

    await syncGlances(dayGlance(day([START], ["break_start", "end"]), NOW));

    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(dismissNotificationAsync).toHaveBeenCalledWith(DAY_ONGOING_ID);
  });

  it("keeps an ongoing notification on Android while the day is open, and takes it away after", async () => {
    Platform.OS = "android";
    await syncGlances(dayGlance(day([START], ["break_start", "end"]), NOW));

    expect(scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: DAY_ONGOING_ID,
      content: { title: "Está trabajando", body: "Entró a las 9:02 · Siguiente: Salir a comer", sticky: true, autoDismiss: false, data: { url: "humetria://" } },
      trigger: { channelId: "day" },
    });

    await syncGlances(dayGlance(null, NOW));
    expect(dismissNotificationAsync).toHaveBeenCalledWith(DAY_ONGOING_ID);
  });

  it("puts the open day as a Live Update on Android 16 and later, instead of the plain notification", async () => {
    Platform.OS = "android";
    jest.mocked(AndroidGlance?.liveUpdates ?? jest.fn()).mockReturnValue(true);
    const glance = dayGlance(day([START], ["break_start", "end"]), NOW, ALBA);

    await syncGlances(glance);

    expect(AndroidGlance?.showLive).toHaveBeenCalledWith(glance);
    expect(scheduleNotificationAsync).not.toHaveBeenCalled();

    await syncGlances(dayGlance(null, NOW));
    expect(AndroidGlance?.hideLive).toHaveBeenCalled();
    jest.mocked(AndroidGlance?.liveUpdates ?? jest.fn()).mockReturnValue(false);
  });

  it("keeps no Live Update until the person turns it on", async () => {
    Platform.OS = "android";
    jest.mocked(AndroidGlance?.liveUpdates ?? jest.fn()).mockReturnValue(true);
    jest.mocked(liveDayChoice).mockResolvedValueOnce("off");

    await syncGlances(dayGlance(day([START], ["break_start", "end"]), NOW));

    expect(AndroidGlance?.showLive).not.toHaveBeenCalled();
    expect(AndroidGlance?.hideLive).toHaveBeenCalled();
    jest.mocked(AndroidGlance?.liveUpdates ?? jest.fn()).mockReturnValue(false);
  });

  it("never fails the screen when a glance is not available", async () => {
    jest.mocked(DayWidget.show).mockImplementationOnce(() => {
      throw new Error("Cannot find native module 'ExpoWidgets'");
    });

    await expect(syncGlances(dayGlance(null, NOW))).resolves.toBeUndefined();
  });
});

describe("extensionsOn", () => {
  it("is on unless the build says off", () => {
    expect(extensionsOn(undefined)).toBe(true);
    expect(extensionsOn("")).toBe(true);
    expect(extensionsOn("off")).toBe(false);
  });
});
