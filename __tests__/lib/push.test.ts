import {
  AndroidImportance,
  getDevicePushTokenAsync,
  getPermissionsAsync,
  type NotificationPermissionsStatus,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
  type Notification,
} from "expo-notifications";
import { PermissionStatus } from "expo-modules-core";
import { Platform } from "react-native";

import { ApiError, apiFetch } from "../../lib/api";
import { forgetPush, noticeLinkOf, registerPush, showNoticesWhileOpen } from "../../lib/push";

jest.mock("../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4 },
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getDevicePushTokenAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
  setNotificationHandler: jest.fn(),
}));

const session = { slug: "alba del bajío", name: "María López", token: "s-1" };
const iphone = "a".repeat(64);

function permission(granted: boolean, canAskAgain = true): NotificationPermissionsStatus {
  return { granted, canAskAgain, expires: "never", status: granted ? PermissionStatus.GRANTED : PermissionStatus.DENIED };
}

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = "ios";
  jest.mocked(apiFetch).mockResolvedValue(null);
  jest.mocked(getPermissionsAsync).mockResolvedValue(permission(true));
  jest.mocked(requestPermissionsAsync).mockResolvedValue(permission(true));
  jest.mocked(getDevicePushTokenAsync).mockResolvedValue({ type: "ios", data: iphone });
});

describe("registerPush", () => {
  it("hands the server the token Apple gave the phone, with the session", async () => {
    await expect(registerPush(session)).resolves.toBe(true);

    expect(apiFetch).toHaveBeenCalledWith("/companies/alba%20del%20baj%C3%ADo/push", { method: "PUT", body: { platform: "ios", token: iphone }, sessionToken: "s-1" });
    expect(setNotificationChannelAsync).not.toHaveBeenCalled();
  });

  it("on Android, opens the «Avisos» channel the server names, then hands Google's token", async () => {
    Platform.OS = "android";
    jest.mocked(getDevicePushTokenAsync).mockResolvedValue({ type: "android", data: "fcm:token" });

    await registerPush(session);

    expect(setNotificationChannelAsync).toHaveBeenCalledWith("notices", { name: "Avisos", importance: AndroidImportance.HIGH });
    expect(apiFetch).toHaveBeenCalledWith("/companies/alba%20del%20baj%C3%ADo/push", { method: "PUT", body: { platform: "android", token: "fcm:token" }, sessionToken: "s-1" });
  });

  it("asks the person once when the system has not asked yet", async () => {
    jest.mocked(getPermissionsAsync).mockResolvedValue(permission(false));

    await expect(registerPush(session)).resolves.toBe(true);

    expect(requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it("hands nothing when the person said no, or the system will not ask again", async () => {
    jest.mocked(getPermissionsAsync).mockResolvedValue(permission(false));
    jest.mocked(requestPermissionsAsync).mockResolvedValue(permission(false));
    await expect(registerPush(session)).resolves.toBe(false);

    jest.mocked(getPermissionsAsync).mockResolvedValue(permission(false, false));
    await expect(registerPush(session)).resolves.toBe(false);

    expect(requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(getDevicePushTokenAsync).not.toHaveBeenCalled();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("never fails the screen: no token from the system or no server is only no notices", async () => {
    jest.mocked(getDevicePushTokenAsync).mockRejectedValueOnce(new Error("no Firebase"));
    await expect(registerPush(session)).resolves.toBe(false);

    jest.mocked(apiFetch).mockRejectedValueOnce(new ApiError("network_error", 0));
    await expect(registerPush(session)).resolves.toBe(false);
  });

  it("hands nothing from a platform other than a phone's", async () => {
    Platform.OS = "web";

    await expect(registerPush(session)).resolves.toBe(false);

    expect(getPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe("forgetPush", () => {
  it("gives up the phone's token on the server", async () => {
    await forgetPush(session);

    expect(apiFetch).toHaveBeenCalledWith("/companies/alba%20del%20baj%C3%ADo/push", { method: "DELETE", sessionToken: "s-1" });
  });

  it("never stops the person from leaving", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("network_error", 0));

    await expect(forgetPush(session)).resolves.toBeUndefined();
  });
});

describe("noticeLinkOf", () => {
  it("opens Semana for a reviewed mark, an answered correction or reviewed overtime", () => {
    expect(noticeLinkOf("mark_reviewed")).toBe("/week");
    expect(noticeLinkOf("correction_resolved")).toBe("/week");
    expect(noticeLinkOf("overtime_reviewed")).toBe("/week");
  });

  it("opens Hoy for a pending survey and for a kind it does not know", () => {
    expect(noticeLinkOf("survey_pending")).toBe("/");
    expect(noticeLinkOf("something_new")).toBe("/");
  });

  it("opens nothing for a notice that is not the server's", () => {
    expect(noticeLinkOf(undefined)).toBeNull();
    expect(noticeLinkOf(7)).toBeNull();
  });
});

describe("showNoticesWhileOpen", () => {
  function arrived(data: Record<string, unknown>): Notification {
    return {
      date: 0,
      request: { identifier: "n", content: { title: "Registro de jornada", subtitle: null, body: "x", data, sound: null, categoryIdentifier: null, launchImageName: null, badge: null, attachments: [], threadIdentifier: null }, trigger: null },
    };
  }

  it("shows a notice of the server on top of the open app, and keeps the app's own reminders quiet as before", async () => {
    showNoticesWhileOpen();
    const handler = jest.mocked(setNotificationHandler).mock.calls[0]?.[0];

    await expect(handler?.handleNotification(arrived({ kind: "mark_reviewed" }))).resolves.toEqual({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false });
    await expect(handler?.handleNotification(arrived({ url: "/" }))).resolves.toEqual({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false });
  });
});
