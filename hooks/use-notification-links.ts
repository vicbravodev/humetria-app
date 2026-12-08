import { addNotificationResponseReceivedListener, getLastNotificationResponse, type NotificationResponse } from "expo-notifications";
import { type Href, router } from "expo-router";
import { useEffect } from "react";

import type { NextMark } from "../types/worker";

const MARKS: readonly NextMark[] = ["start", "break_start", "break_end", "end"];

function isMark(value: string | null): value is NextMark {
  return MARKS.some((mark) => mark === value);
}

/** Where a notification of the app opens: a mark it named, or Inicio; never an address it does not know. */
export function linkOf(url: unknown): Href | null {
  if (typeof url !== "string") return null;
  const mark = /^humetria:\/\/mark\?type=([a-z_]+)$/.exec(url)?.[1] ?? null;
  return isMark(mark) ? { pathname: "/mark", params: { type: mark } } : "/";
}

function follow(response: NotificationResponse | null): void {
  const link = linkOf(response?.notification.request.content.data?.["url"]);
  if (link !== null) router.push(link);
}

/** A tap on the reminder or on the ongoing notification opens the step it names, whether the app was closed or open. */
export function useNotificationLinks(): void {
  useEffect(() => {
    follow(getLastNotificationResponse());
    const subscription = addNotificationResponseReceivedListener(follow);
    return () => {
      subscription.remove();
    };
  }, []);
}
