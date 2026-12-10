import { impactAsync, notificationAsync, performAndroidHapticsAsync, selectionAsync } from "expo-haptics";
import { Platform } from "react-native";

import { failureFeel, selectionFeel, stepFeel, successFeel, warningFeel } from "../../lib/feel";

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
  AndroidHaptics: { Confirm: "confirm", Reject: "reject" },
}));

afterEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

describe("on iPhone (canvas «Movimiento», column Vibración)", () => {
  it("says a mark stayed with success, a flagged one with a warning and a failure with an error", () => {
    successFeel();
    warningFeel();
    failureFeel();
    expect(jest.mocked(notificationAsync).mock.calls).toEqual([["success"], ["warning"], ["error"]]);
  });

  it("ticks each verified step lightly and a new tab with the selection tick", () => {
    stepFeel();
    selectionFeel();
    expect(impactAsync).toHaveBeenCalledWith("light");
    expect(selectionAsync).toHaveBeenCalledTimes(1);
  });
});

describe("on Android", () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, "OS", "android");
  });

  it("uses Material's Confirm for a mark that stayed and Reject for a flagged one or a failure", () => {
    successFeel();
    warningFeel();
    failureFeel();
    expect(jest.mocked(performAndroidHapticsAsync).mock.calls).toEqual([["confirm"], ["reject"], ["reject"]]);
    expect(notificationAsync).not.toHaveBeenCalled();
  });
});
