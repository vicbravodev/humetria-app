import { renderHook } from "@testing-library/react-native";
import { addNotificationResponseReceivedListener, getLastNotificationResponse, type NotificationResponse } from "expo-notifications";
import { router } from "expo-router";

import { linkOf, useNotificationLinks } from "../../hooks/use-notification-links";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-notifications", () => ({
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(() => null),
}));

function response(url: unknown): NotificationResponse {
  return {
    actionIdentifier: "expo.modules.notifications.actions.DEFAULT",
    notification: {
      date: 0,
      request: { identifier: "exit-reminder", content: { title: null, subtitle: null, body: null, data: { url }, sound: null, categoryIdentifier: null, launchImageName: null, badge: null, attachments: [], threadIdentifier: null }, trigger: null },
    },
  };
}

describe("linkOf", () => {
  it("opens the mark of the step the glance named", () => {
    expect(linkOf("humetria://mark?type=end")).toEqual({ pathname: "/mark", params: { type: "end" } });
  });

  it("opens Inicio for its own link and for anything it does not know", () => {
    expect(linkOf("humetria://")).toBe("/");
    expect(linkOf("/")).toBe("/");
    expect(linkOf("humetria://mark?type=sleep")).toBe("/");
    expect(linkOf("https://evil.example/mark?type=end")).toBe("/");
    expect(linkOf(42)).toBeNull();
  });
});

describe("useNotificationLinks", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("follows the notification that opened the app", async () => {
    jest.mocked(getLastNotificationResponse).mockReturnValueOnce(response("humetria://mark?type=end"));

    await renderHook(() => {
      useNotificationLinks();
    });

    expect(router.push).toHaveBeenCalledWith({ pathname: "/mark", params: { type: "end" } });
  });

  it("follows a notification tapped while the app is open, and stops listening when it goes", async () => {
    const remove = jest.fn();
    jest.mocked(addNotificationResponseReceivedListener).mockReturnValueOnce({ remove });
    const { unmount } = await renderHook(() => {
      useNotificationLinks();
    });

    const listener = jest.mocked(addNotificationResponseReceivedListener).mock.calls[0]?.[0];
    listener?.(response("humetria://"));
    expect(router.push).toHaveBeenCalledWith("/");

    await unmount();
    expect(remove).toHaveBeenCalled();
  });
});
