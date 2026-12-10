import { addNotificationResponseReceivedListener, getLastNotificationResponse, type NotificationResponse } from "expo-notifications";
import { addListener, type Action, initial } from "expo-quick-actions";
import { type Href, router } from "expo-router";
import { useEffect } from "react";

import { noticeLinkOf } from "../lib/push";
import type { NextMark } from "../types/worker";

const MARKS: readonly NextMark[] = ["start", "break_start", "break_end", "end"];

function isMark(value: string | null): value is NextMark {
  return MARKS.some((mark) => mark === value);
}

/** Where a notification of the app opens: a mark it named, or Inicio; never an address it does not know. */
const PAGES: Partial<Record<string, Href>> = { "humetria://week": "/week", "humetria://vacations/request": "/vacations/request" };

export function linkOf(url: unknown): Href | null {
  if (typeof url !== "string") return null;
  const page = PAGES[url];
  if (page !== undefined) return page;
  const mark = /^humetria:\/\/mark\?type=([a-z_]+)$/.exec(url)?.[1] ?? null;
  return isMark(mark) ? { pathname: "/mark", params: { type: mark } } : "/";
}

/** A reminder of the app names its page (`url`); a notice of the server, only its kind. */
function follow(response: NotificationResponse | null): void {
  const data = response?.notification.request.content.data;
  const link = linkOf(data?.["url"]) ?? noticeLinkOf(data?.["kind"]);
  if (link !== null) router.push(link);
}

/** expo-quick-actions types `initial` as `Action | undefined`, but iOS gives null when no action opened the app. */
function isAction(value: unknown): value is Action {
  return typeof value === "object" && value !== null && "id" in value;
}

function followAction(action: Action): void {
  const link = linkOf(action.params?.["url"]);
  if (link !== null) router.push(link);
}

/**
 * A tap on the reminder, on the ongoing notification, on a notice of the server or on an action of the icon opens the step it
 * names, whether the app was closed or open.
 */
export function useNotificationLinks(): void {
  useEffect(() => {
    follow(getLastNotificationResponse());
    const launched: unknown = initial;
    if (isAction(launched)) followAction(launched);
    const notifications = addNotificationResponseReceivedListener(follow);
    const actions = addListener(followAction);
    return () => {
      notifications.remove();
      actions.remove();
    };
  }, []);
}
