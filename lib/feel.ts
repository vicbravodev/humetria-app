import { ImpactFeedbackStyle, impactAsync, NotificationFeedbackType, notificationAsync } from "expo-haptics";

/*
 * What the hand feels: a light tap on the main step, success when a mark is recorded, an error when it was not. A phone
 * without haptics, or with them off, simply does not vibrate.
 */

export function tapFeel(): void {
  impactAsync(ImpactFeedbackStyle.Light).catch(() => undefined);
}

export function successFeel(): void {
  notificationAsync(NotificationFeedbackType.Success).catch(() => undefined);
}

export function failureFeel(): void {
  notificationAsync(NotificationFeedbackType.Error).catch(() => undefined);
}
