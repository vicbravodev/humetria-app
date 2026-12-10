import { useEffect } from "react";
import { AppState } from "react-native";

import { applyFreshUpdate, awayLongEnough, expoUpdater, type Updater } from "../lib/fresh-update";

/**
 * Applies an update over the air when the person comes back after a while away, before they touch anything. A launch already
 * picks up the update by itself (expo-updates, checkAutomatically ON_LOAD); this covers the phone that keeps the app in memory
 * for days. Never after a short trip out, so it never cuts a mark or a form in half.
 */
export function useFreshUpdate(updater: Updater = expoUpdater): void {
  useEffect(() => {
    let leftAt: number | null = null;
    let running = false;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        leftAt = Date.now();
        return;
      }
      if (state !== "active") return;
      const due = awayLongEnough(leftAt, Date.now());
      leftAt = null;
      if (!due || running) return;
      running = true;
      void applyFreshUpdate(updater).finally(() => {
        running = false;
      });
    });
    return () => {
      subscription.remove();
    };
  }, [updater]);
}
