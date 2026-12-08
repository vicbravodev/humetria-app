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

import { type Day, workedMinutes } from "./day";

/*
 * «Salida olvidada»: a reminder on the phone itself, an hour after the planned day is worked, while the exit was not marked.
 * It says no name nor hours, so it can show on a locked screen; marking the exit takes it away.
 */

export const EXIT_REMINDER_ID = "exit-reminder";

const GRACE_MINUTES = 60;
const SUPPOSED_BREAK_MINUTES = 60;
const MINUTE = 60_000;

/** When to remind, or none: before the start, after the exit, or for a person without a schedule. */
export function exitReminderAt(day: Day | null, now: Date): Date | null {
  if (day?.schedule == null) return null;
  const last = day.marks.at(-1);
  if (last === undefined || last.type === "end") return null;

  const remaining = (day.schedule.minutes + GRACE_MINUTES - workedMinutes(day.marks, now)) * MINUTE;
  const resumes = last.type === "break_start" ? Math.max(Date.parse(last.at) + SUPPOSED_BREAK_MINUTES * MINUTE, now.getTime()) : now.getTime();
  return new Date(Math.max(resumes + remaining, now.getTime() + MINUTE));
}

async function allowed(): Promise<boolean> {
  const current = await getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await requestPermissionsAsync()).granted;
}

/** Puts the reminder at its time for the day as it stands now; a refusal of the system never fails the screen. */
export async function syncExitReminder(day: Day | null, now: Date): Promise<void> {
  try {
    await cancelScheduledNotificationAsync(EXIT_REMINDER_ID);
    const at = exitReminderAt(day, now);
    if (at === null || !(await allowed())) return;
    if (Platform.OS === "android") await setNotificationChannelAsync("reminders", { name: "Recordatorios", importance: AndroidImportance.HIGH });
    await scheduleNotificationAsync({
      identifier: EXIT_REMINDER_ID,
      content: { title: "¿Ya salió?", body: "No ha marcado su salida. Márquela o corrija su día en Mi semana.", data: { url: "/" } },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: at, channelId: "reminders" },
    });
  } catch {
    // Without notifications the day still shows the exit as the next step.
  }
}
