import { type Action, setItems } from "expo-quick-actions";

import type { DayGlance } from "./glance";

/** What a long press on the icon offers: the next step of the day, Mi semana and Pedir vacaciones. */
export function quickActionsFor(glance: DayGlance): Action[] {
  const mark: Action[] = glance.markUrl === "" ? [] : [{ id: "mark", title: glance.next, icon: "symbol:clock.badge.checkmark", params: { url: glance.markUrl } }];
  return [
    ...mark,
    { id: "week", title: "Mi semana", icon: "symbol:calendar", params: { url: "humetria://week" } },
    { id: "vacations", title: "Pedir vacaciones", icon: "symbol:sun.max", params: { url: "humetria://vacations/request" } },
  ];
}

/** Puts them on the icon each time the day changes; a phone without them keeps the app as it is. */
export async function syncQuickActions(glance: DayGlance): Promise<void> {
  try {
    await setItems(quickActionsFor(glance));
  } catch {
    // Quick actions are a shortcut: the app works the same without them.
  }
}
