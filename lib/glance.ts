import { AndroidImportance, dismissNotificationAsync, scheduleNotificationAsync, setNotificationChannelAsync } from "expo-notifications";
import { Platform } from "react-native";

import DayActivity from "../widgets/day-activity";
import DayWidget from "../widgets/day-widget";
import { type Day, dayPlan, type DayState } from "./day";
import { syncQuickActions } from "./quick-actions";

/*
 * The day seen without opening the app: the widget, the Live Activity on the locked screen (iOS) and the ongoing notification
 * (Android). They say the state and the next step, never the hours worked, which the app shows only after the face or the finger.
 */

export interface DayGlance {
  state: DayState;
  title: string;
  detail: string;
  /** The next step's name, or "" when there is none: iOS keeps the widget's props only without nulls. */
  next: string;
  /** What a tap on a glance opens: always Hoy, so a tap by mistake never records a mark. */
  url: string;
  /** The next mark's screen, only for the long press that names it (quick actions); "" when there is none. */
  markUrl: string;
}

export const DAY_ONGOING_ID = "day-ongoing";

const HOY = "humetria://";

/** What a glance says of the day: a tap opens Hoy, where the big button is the next step. */
export function dayGlance(day: Day | null, now: Date): DayGlance {
  if (day === null) return { state: "none", title: "Hoy no tiene marcas por hacer", detail: "", next: "", url: HOY, markUrl: "" };
  const plan = dayPlan(day, now);
  return {
    state: plan.state,
    title: plan.title,
    detail: plan.detail ?? "",
    next: plan.primary?.label ?? "",
    url: HOY,
    markUrl: plan.primary === null ? "" : `humetria://mark?type=${plan.primary.type}`,
  };
}

function isOpen(glance: DayGlance): boolean {
  return glance.state === "working" || glance.state === "on_break";
}

/**
 * The widget and the Live Activity read their props through the App Group, which a free signature (Personal Team) cannot
 * have: there they show black. Such a build says `EXPO_PUBLIC_IOS_EXTENSIONS=off`.
 */
export function extensionsOn(value: string | undefined): boolean {
  return value !== "off";
}

const EXTENSIONS = extensionsOn(process.env.EXPO_PUBLIC_IOS_EXTENSIONS);

async function syncActivity(glance: DayGlance, extensions: boolean): Promise<void> {
  const current = DayActivity.getInstances();
  if (!extensions) {
    await Promise.all(current.map((activity) => activity.end("immediate")));
    return;
  }
  if (!isOpen(glance)) {
    await Promise.all(current.map((activity) => activity.end("default")));
    return;
  }
  const [first, ...extra] = current;
  await Promise.all(extra.map((activity) => activity.end("immediate")));
  if (first === undefined) DayActivity.start(glance, glance.url);
  else await first.update(glance);
}

async function syncOngoing(glance: DayGlance): Promise<void> {
  if (!isOpen(glance)) {
    await dismissNotificationAsync(DAY_ONGOING_ID);
    return;
  }
  await setNotificationChannelAsync("day", { name: "Mi día", importance: AndroidImportance.LOW });
  await scheduleNotificationAsync({
    identifier: DAY_ONGOING_ID,
    content: { title: glance.title, body: glance.next === "" ? glance.detail : `${glance.detail} · Siguiente: ${glance.next}`, sticky: true, autoDismiss: false, data: { url: glance.url } },
    trigger: { channelId: "day" },
  });
}

async function attempt(step: () => Promise<void>): Promise<void> {
  try {
    await step();
  } catch {
    // Expo Go, an iPhone without Live Activities, a phone that turned notifications off: the app still shows the day.
  }
}

/** Puts the day on every glance of this phone; one that is not available never fails the screen. */
export async function syncGlances(glance: DayGlance, extensions: boolean = EXTENSIONS): Promise<void> {
  if (extensions || Platform.OS === "android") {
    await attempt(() => {
      DayWidget.show(glance);
      return Promise.resolve();
    });
  }
  await syncQuickActions(glance);
  if (Platform.OS === "ios") await attempt(() => syncActivity(glance, extensions));
  if (Platform.OS === "android") await attempt(() => syncOngoing(glance));
}
