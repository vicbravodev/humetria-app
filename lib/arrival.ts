import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  GeofencingEventType,
  hasStartedGeofencingAsync,
  requestBackgroundPermissionsAsync,
  requestForegroundPermissionsAsync,
  startGeofencingAsync,
  stopGeofencingAsync,
} from "expo-location";
import { getPermissionsAsync, requestPermissionsAsync, scheduleNotificationAsync } from "expo-notifications";
import { defineTask } from "expo-task-manager";

import { isRecord } from "./guards";
import type { Zone } from "./punch";

/*
 * «Recordarme al llegar»: the phone watches the circles of the person's center and, on arriving, reminds them to mark the start.
 * Off until the person turns it on, since it needs the location always; the position never leaves the phone for this, and the
 * reminder only opens Marcar, which takes the position again and lets the server decide the zone.
 */

export const ARRIVAL_TASK = "humetria-arrival";

/** iOS does not watch circles smaller than this reliably. */
const SMALLEST_RADIUS = 100;
const LAST_REMINDER = "humetria-arrival/last";

function settingKey(slug: string): string {
  return `humetria-arrival/${slug}`;
}

export async function arrivalOn(slug: string): Promise<boolean> {
  return (await AsyncStorage.getItem(settingKey(slug))) === "on";
}

async function watch(zones: readonly Zone[]): Promise<void> {
  await startGeofencingAsync(
    ARRIVAL_TASK,
    zones.map((zone, index) => ({
      identifier: `zone-${String(index)}`,
      latitude: zone.latitude,
      longitude: zone.longitude,
      radius: Math.max(zone.radius, SMALLEST_RADIUS),
      notifyOnEnter: true,
      notifyOnExit: false,
    })),
  );
}

async function stop(): Promise<void> {
  if (await hasStartedGeofencingAsync(ARRIVAL_TASK)) await stopGeofencingAsync(ARRIVAL_TASK);
}

async function notificationsAllowed(): Promise<boolean> {
  const current = await getPermissionsAsync();
  if (current.granted) return true;
  return current.canAskAgain && (await requestPermissionsAsync()).granted;
}

export type ArrivalTurn = "on" | "off" | "denied" | "no_zones";

/** The switch of Cuenta: on asks for the location always (and the notifications), off stops watching. */
export async function turnArrival(slug: string, on: boolean, zones: readonly Zone[]): Promise<ArrivalTurn> {
  if (!on) {
    await AsyncStorage.removeItem(settingKey(slug));
    await stop();
    return "off";
  }
  if (zones.length === 0) return "no_zones";
  if (!(await requestForegroundPermissionsAsync()).granted) return "denied";
  if (!(await requestBackgroundPermissionsAsync()).granted) return "denied";
  await notificationsAllowed();
  await watch(zones);
  await AsyncStorage.setItem(settingKey(slug), "on");
  return "on";
}

/** Marcar keeps the circles as the center has them now; a refusal of the system never fails it. */
export async function refreshArrival(slug: string, zones: readonly Zone[]): Promise<void> {
  try {
    if (!(await arrivalOn(slug))) return;
    if (zones.length === 0) await stop();
    else await watch(zones);
  } catch {
    // The reminder is a help: Marcar works without it.
  }
}

function entered(data: unknown): boolean {
  return isRecord(data) && data["eventType"] === GeofencingEventType.Enter;
}

async function remindOnce(): Promise<void> {
  const today = new Date(Date.now()).toDateString();
  if ((await AsyncStorage.getItem(LAST_REMINDER)) === today) return;
  await AsyncStorage.setItem(LAST_REMINDER, today);
  await scheduleNotificationAsync({
    identifier: "arrival",
    content: { title: "¿Ya llegó?", body: "Marque su entrada en Humetría.", data: { url: "humetria://mark?type=start" } },
    trigger: null,
  });
}

/** Must run at the top of the bundle: the system may start the app only to say the person arrived. */
export function defineArrivalReminder(): void {
  defineTask(ARRIVAL_TASK, async ({ data }) => {
    if (entered(data)) await remindOnce();
  });
}
