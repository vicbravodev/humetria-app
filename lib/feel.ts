import {
  AndroidHaptics,
  ImpactFeedbackStyle,
  impactAsync,
  NotificationFeedbackType,
  notificationAsync,
  performAndroidHapticsAsync,
  selectionAsync,
} from "expo-haptics";
import { Platform } from "react-native";

/*
 * What the hand feels (canvas «Movimiento», column Vibración): a light tap on the main step and on each verified step,
 * success when a mark stays, a warning when it stays flagged, an error when it did not. Android uses Material's own
 * Confirm and Reject. A phone without haptics, or with them off, simply does not vibrate.
 */

const quietly = (feel: Promise<void>): void => {
  feel.catch(() => undefined);
};

export function tapFeel(): void {
  quietly(impactAsync(ImpactFeedbackStyle.Light));
}

/** Each step of Marcar as it ticks, and a mark sent once the signal came back. */
export function stepFeel(): void {
  quietly(impactAsync(ImpactFeedbackStyle.Light));
}

/** Another tab. */
export function selectionFeel(): void {
  quietly(selectionAsync());
}

export function successFeel(): void {
  if (Platform.OS === "android") quietly(performAndroidHapticsAsync(AndroidHaptics.Confirm));
  else quietly(notificationAsync(NotificationFeedbackType.Success));
}

/** A mark that stayed but flagged, or something about to be erased. */
export function warningFeel(): void {
  if (Platform.OS === "android") quietly(performAndroidHapticsAsync(AndroidHaptics.Reject));
  else quietly(notificationAsync(NotificationFeedbackType.Warning));
}

export function failureFeel(): void {
  if (Platform.OS === "android") quietly(performAndroidHapticsAsync(AndroidHaptics.Reject));
  else quietly(notificationAsync(NotificationFeedbackType.Error));
}
