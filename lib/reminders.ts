import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from "expo-notifications";
import { Platform } from "react-native";

import type { NextMark } from "../types/worker";
import { countedOf, type Day, type DayMark, localDate } from "./day";
import type { UpcomingDay } from "./upcoming";

/*
 * «Recordatorios de marcaje»: reminders on the phone itself to mark the entry, the return from lunch and the exit, for today
 * and the next days the server gave (UpcomingDay). They say no name nor hours, so they can show on a locked screen. Marking
 * from the app takes away the one it answers; a mark made elsewhere (a kiosk, RH) takes it away once Hoy reads the day again.
 * One switch in Cuenta turns them all off.
 */

export type ReminderKind = "entry" | "lunch_return" | "exit_soon" | "exit_missed";

export interface Reminder {
  /** `reminder:{kind}:{date}`, the date of the day it belongs to: scheduling the same id again replaces it. */
  id: string;
  kind: ReminderKind;
  /** When it should show (ms). A missed exit may be in the past: it then shows a minute after it is first put. */
  at: number;
}

/** What the phone shows of each, and where a tap goes (use-notification-links). */
export const REMINDER_TEXTS: Record<ReminderKind, { title: string; body: string; url: string }> = {
  entry: { title: "Ya casi es su hora de entrada", body: "Recuerde marcar su entrada.", url: "humetria://mark?type=start" },
  lunch_return: { title: "¿Ya regresó de comer?", body: "Recuerde marcar su regreso.", url: "humetria://mark?type=break_end" },
  exit_soon: { title: "Ya casi es su hora de salida", body: "Recuerde marcar su salida antes de irse.", url: "/" },
  exit_missed: { title: "¿Ya salió?", body: "No ha marcado su salida. Márquela o corrija su día en Mi semana.", url: "/" },
};

const MINUTE = 60_000;
/** The entry and the exit are reminded this long before. */
const AHEAD = 10 * MINUTE;
/** A missed exit is reminded this long after the day is worked. */
const GRACE = 60 * MINUTE;
/** A lunch RH did not set is supposed to last an hour, only to remind the return. */
const SUPPOSED_LUNCH_MINUTES = 60;
/** iOS keeps 64 pending notifications for the whole app; the reminders take no more than these. */
export const MAX_REMINDERS = 48;
/** A reminder this close is not put: the phone may not show it in time. */
const TOO_CLOSE = 30_000;
/** How far from a mark the reminder it answers can be. */
const HALF_DAY = 12 * 60 * MINUTE;

/** The reminder of the exit before this one, kept until no phone has it. */
const LEGACY_ID = "exit-reminder";
const PLAN_KEY = "humetria-reminders/plan";
const SWITCH_KEY = "humetria-reminders/enabled";

function reminder(kind: ReminderKind, date: string, at: number): Reminder {
  return { id: `reminder:${kind}:${date}`, kind, at };
}

/**
 * When the day open in `marks` ends, as Hoy reckons it: the agreed minutes not yet worked after the last start, the part of the
 * lunch the law does not count (once, if it was not taken), and on a lunch, its end (as long as agreed, an hour if not set).
 */
function exitAt(schedule: NonNullable<Day["schedule"]>, marks: readonly DayMark[], now: number): number {
  let worked = 0;
  let paused = 0;
  let openedAt: number | null = null;
  let pausedAt: number | null = null;
  for (const mark of marks) {
    const at = Date.parse(mark.at);
    if (openedAt !== null) worked += at - openedAt;
    if (pausedAt !== null) paused += at - pausedAt;
    openedAt = mark.type === "start" || mark.type === "break_end" ? at : null;
    pausedAt = mark.type === "break_start" ? at : null;
  }
  const lunch = schedule.lunchMinutes ?? 0;
  let from = now;
  if (pausedAt !== null) {
    // A lunch longer than agreed moves the exit as it lasts, as Hoy shows it.
    from = Math.max(now, pausedAt + (schedule.lunchMinutes ?? SUPPOSED_LUNCH_MINUTES) * MINUTE);
    paused += from - pausedAt;
  } else if (openedAt !== null) {
    worked += now - openedAt;
  }
  const tookLunch = marks.some((mark) => mark.type === "break_start");
  const counted = countedOf(schedule, Math.floor(paused / MINUTE)) * MINUTE;
  const pending = tookLunch ? 0 : (lunch - countedOf(schedule, lunch)) * MINUTE;
  return from + schedule.minutes * MINUTE - worked - counted + pending;
}

/**
 * The reminders the day and the next days call for, the nearest first, at most MAX_REMINDERS. `day` is Hoy's (null: the
 * company keeps no attendance in the app, so none); `upcoming` the next days (null when they could not be read: only today's
 * marks then count); `queued` the marks kept in the phone without a connection, which the server does not know yet.
 */
export function planReminders(day: Day | null, upcoming: readonly UpcomingDay[] | null, queued: readonly { type: NextMark; at: number }[], now: Date): Reminder[] {
  if (day === null) return [];
  const timezone = day.timezone;
  const today = localDate(now, timezone);
  const dateOf = (at: string) => localDate(new Date(at), timezone);
  const marks: DayMark[] = [...day.marks, ...queued.map((mark) => ({ type: mark.type, time: "", at: new Date(mark.at).toISOString() }))]
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const last = marks.at(-1);
  const startedToday = marks.some((mark) => mark.type === "start" && dateOf(mark.at) === today);
  const out: Reminder[] = [];

  for (const next of upcoming ?? []) {
    const startsAt = next.schedule?.startsAt ?? null;
    const endsAt = next.schedule?.endsAt ?? null;
    if (next.date < today || next.off !== null || startsAt === null || endsAt === null) continue;
    // Today counts only until the person marks the entry: from then on, their marks say when they leave.
    if (next.date === today && startedToday) continue;
    out.push(reminder("entry", next.date, Date.parse(startsAt) - AHEAD));
    out.push(reminder("exit_soon", next.date, Date.parse(endsAt) - AHEAD));
  }

  if (last?.type === "break_start") {
    const lunch = day.schedule?.lunchMinutes ?? SUPPOSED_LUNCH_MINUTES;
    out.push(reminder("lunch_return", dateOf(last.at), Date.parse(last.at) + lunch * MINUTE));
  }

  // A day open: the one started today, or the one of a night shift started yesterday.
  const opened = [...marks].reverse().find((mark) => mark.type === "start");
  if (day.schedule !== null && last !== undefined && last.type !== "end" && opened !== undefined) {
    // The whole day counts, as in Hoy: also what was worked before a «Regresé a trabajar».
    const exit = exitAt(day.schedule, marks, now.getTime());
    out.push(reminder("exit_soon", dateOf(opened.at), exit - AHEAD));
    out.push(reminder("exit_missed", dateOf(opened.at), exit + GRACE));
  }

  return out
    .filter((item) => item.kind === "exit_missed" || item.at > now.getTime())
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_REMINDERS);
}

type Kept = { id: string; at: number };

function isKept(value: unknown): value is Kept {
  return typeof value === "object" && value !== null && "id" in value && "at" in value && typeof value.id === "string" && typeof value.at === "number";
}

async function kept(): Promise<Kept[]> {
  try {
    const parsed: unknown = JSON.parse((await AsyncStorage.getItem(PLAN_KEY)) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isKept) : [];
  } catch {
    return [];
  }
}

async function cancel(ids: readonly string[]): Promise<void> {
  for (const id of ids) {
    try {
      await cancelScheduledNotificationAsync(id);
    } catch {
      // One the system no longer has is already gone.
    }
  }
}

/** Asked once while the app runs: Android says it may ask again after a no, and Hoy syncs every minute. */
let asked = false;

async function allowed(): Promise<boolean> {
  const current = await getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain || asked) return false;
  asked = true;
  return (await requestPermissionsAsync()).granted;
}

/** One change of the reminders at a time: two at once would each keep their own list, and lose what the other put. */
let line: Promise<void> = Promise.resolve();

function inLine(task: () => Promise<void>): Promise<void> {
  const next = line.then(task);
  line = next.catch(() => undefined);
  return next;
}

/** Whether the person keeps the reminders: on until they turn them off in Cuenta. */
export async function remindersOn(): Promise<boolean> {
  return (await AsyncStorage.getItem(SWITCH_KEY)) !== "off";
}

async function cancelAll(): Promise<void> {
  try {
    const previous = await kept();
    await cancel([LEGACY_ID, ...previous.map((item) => item.id)]);
    await AsyncStorage.removeItem(PLAN_KEY);
  } catch {
    // Without storage there is nothing kept to take away.
  }
}

/** Takes every reminder off the phone: the session ended, or the person turned them off. */
export function cancelAllReminders(): Promise<void> {
  return inLine(cancelAll);
}

export function setReminders(on: boolean): Promise<void> {
  return inLine(async () => {
    await AsyncStorage.setItem(SWITCH_KEY, on ? "on" : "off");
    if (!on) await cancelAll();
  });
}

/**
 * Leaves on the phone exactly the reminders of `plan`: puts the new ones and those whose time moved, takes away the rest, and
 * touches nothing that did not change (Hoy reads the day every minute). The phone's own clock decides what is too late, since
 * it is the one that shows them. A refusal of the system never fails the screen, and one reminder that fails leaves the others.
 */
export function syncReminders(plan: readonly Reminder[], phoneNow: number = Date.now()): Promise<void> {
  return inLine(() => sync(plan, phoneNow));
}

async function sync(plan: readonly Reminder[], phoneNow: number): Promise<void> {
  try {
    await cancel([LEGACY_ID]);
    if (!(await remindersOn())) {
      await cancelAll();
      return;
    }
    const previous = await kept();
    // One already put stays while its time did not move, also in the last seconds before it shows.
    const stays = previous.filter((item) => plan.some((want) => want.id === item.id && want.at === item.at));
    const changed = plan.filter((want) => !stays.some((item) => item.id === want.id));
    // A new one too close might not show in time: the phone leaves it, but a missed exit shows a minute later.
    const fresh = changed.filter((want) => want.kind === "exit_missed" || want.at > phoneNow + TOO_CLOSE);
    // Away: those no longer planned, and those whose time moved where the new one is not put (putting it replaces the old).
    await cancel(previous.filter((item) => !stays.includes(item) && !fresh.some((want) => want.id === item.id)).map((item) => item.id));
    if (fresh.length > 0 && (await allowed())) {
      if (Platform.OS === "android") await setNotificationChannelAsync("reminders", { name: "Recordatorios", importance: AndroidImportance.HIGH });
      for (const item of fresh) {
        const text = REMINDER_TEXTS[item.kind];
        try {
          await scheduleNotificationAsync({
            identifier: item.id,
            content: { title: text.title, body: text.body, data: { url: text.url } },
            trigger: { type: SchedulableTriggerInputTypes.DATE, date: new Date(Math.max(item.at, phoneNow + MINUTE)), channelId: "reminders" },
          });
          stays.push({ id: item.id, at: item.at });
        } catch {
          // Tried again when the plan next changes.
        }
      }
    }
    await AsyncStorage.setItem(PLAN_KEY, JSON.stringify(stays));
  } catch {
    // Without notifications Hoy still shows the next step.
  }
}

/** What each mark answers: marking it takes those reminders away at once, before Hoy reads the day again. */
const ANSWERS: Record<NextMark, readonly ReminderKind[]> = {
  start: ["entry"],
  break_start: [],
  break_end: ["lunch_return"],
  // The day can end from the lunch: no return is due then.
  end: ["exit_soon", "exit_missed", "lunch_return"],
};

/**
 * Takes away the reminders a mark made now answers: those of its kind due from half a day before to half a day after (a night
 * shift too), never the next day's entry when the person comes back to work in the afternoon.
 */
export function cancelRemindersFor(type: NextMark, now: number = Date.now()): Promise<void> {
  return inLine(() => cancelFor(type, now));
}

async function cancelFor(type: NextMark, now: number): Promise<void> {
  try {
    const previous = await kept();
    const answered = previous.filter((item) => {
      const kind = item.id.split(":")[1];
      return ANSWERS[type].some((answers) => answers === kind) && item.at > now - HALF_DAY && item.at < now + HALF_DAY;
    });
    if (answered.length === 0) return;
    await cancel(answered.map((item) => item.id));
    await AsyncStorage.setItem(PLAN_KEY, JSON.stringify(previous.filter((item) => !answered.includes(item))));
  } catch {
    // Hoy takes it away when it reads the day again.
  }
}
