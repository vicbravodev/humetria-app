import AsyncStorage from "@react-native-async-storage/async-storage";
import { BackgroundTaskResult, registerTaskAsync, unregisterTaskAsync } from "expo-background-task";
import { defineTask, isTaskRegisteredAsync } from "expo-task-manager";

import { asyncStore } from "./async-store";
import { offlineStore } from "./offline-store";
import { deliverQueue } from "./remote";

/*
 * The delivery of offline marks while the app is closed: the system wakes it (iOS's BGTaskScheduler, Android's WorkManager)
 * at most every 15 minutes, and only while a mark waits. Each mark carries its own signature and ticket, so no session is needed.
 */

export const OFFLINE_DELIVERY_TASK = "humetria-offline-delivery";

const MARK_KEY = /^humetria-offline\/([^/]+)\/mark\//;

async function companiesWithMarks(): Promise<string[]> {
  const slugs = (await AsyncStorage.getAllKeys()).flatMap((key) => {
    const slug = MARK_KEY.exec(key)?.[1];
    return slug === undefined ? [] : [slug];
  });
  return [...new Set(slugs)];
}

async function deliverIn(slug: string, now: () => number): Promise<boolean> {
  const store = offlineStore(asyncStore(slug));
  const waiting = (await store.marks()).some((mark) => mark.state === "queued");
  if (!waiting) return true;
  try {
    await deliverQueue(store, slug, now);
    return true;
  } catch {
    return false;
  }
}

/** Delivers what waits in every company of the phone; one that fails does not stop the others. */
export async function deliverEverywhere(now: () => number): Promise<BackgroundTaskResult> {
  const results = await Promise.all((await companiesWithMarks()).map((slug) => deliverIn(slug, now)));
  return results.every(Boolean) ? BackgroundTaskResult.Success : BackgroundTaskResult.Failed;
}

/** Asks the system to wake the app while a mark waits, and to stop once none does; a refusal never fails the app. */
export async function keepDeliveryScheduled(waiting: boolean): Promise<void> {
  try {
    const registered = await isTaskRegisteredAsync(OFFLINE_DELIVERY_TASK);
    if (waiting && !registered) await registerTaskAsync(OFFLINE_DELIVERY_TASK, { minimumInterval: 15 });
    if (!waiting && registered) await unregisterTaskAsync(OFFLINE_DELIVERY_TASK);
  } catch {
    // Without background tasks (Expo Go, a phone that turned them off) the app still delivers when it opens.
  }
}

/** Must run at the top of the bundle, before any screen: the system may start the app only to run the task. */
export function defineOfflineDelivery(): void {
  defineTask(OFFLINE_DELIVERY_TASK, () => deliverEverywhere(() => Date.now()));
}
