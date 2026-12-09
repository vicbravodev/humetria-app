import { focusManager } from "@tanstack/react-query";
import { AppState } from "react-native";

/**
 * React Native has no window to focus: without this, coming back to the app read nothing again, so Hoy kept the hours of
 * when it was left and a session that ended in the meantime went unnoticed until the app was closed (Victor, 2026-12-09).
 */
export function listenToAppFocus(): void {
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener("change", (state) => {
      handleFocus(state === "active");
    });
    return () => {
      subscription.remove();
    };
  });
}
