import { renderHook } from "@testing-library/react-native";
import { addNotificationResponseReceivedListener, getLastNotificationResponse, type NotificationResponse } from "expo-notifications";
import { addListener } from "expo-quick-actions";
import { router } from "expo-router";

import { linkOf, useNotificationLinks } from "../../hooks/use-notification-links";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
let mockInitial: { id: string; title: string; params: { url: string } } | null | undefined;
jest.mock("expo-quick-actions", () => ({
  get initial() {
    return mockInitial;
  },
  addListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock("expo-notifications", () => ({
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(() => null),
}));

function response(url: unknown, kind?: string): NotificationResponse {
  return {
    actionIdentifier: "expo.modules.notifications.actions.DEFAULT",
    notification: {
      date: 0,
      request: { identifier: "exit-reminder", content: { title: null, subtitle: null, body: null, data: kind === undefined ? { url } : { kind }, sound: null, categoryIdentifier: null, launchImageName: null, badge: null, attachments: [], threadIdentifier: null }, trigger: null },
    },
  };
}

describe("linkOf", () => {
  it("opens the mark of the step the glance named", () => {
    expect(linkOf("humetria://mark?type=end")).toEqual({ pathname: "/mark", params: { type: "end" } });
  });

  it("opens Mi semana and Pedir vacaciones, which the icon offers", () => {
    expect(linkOf("humetria://week")).toBe("/week");
    expect(linkOf("humetria://vacations/request")).toBe("/vacations/request");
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

  it("opens nothing when iOS says no action of the icon opened the app (it says null, not undefined)", async () => {
    mockInitial = null;

    await renderHook(() => {
      useNotificationLinks();
    });

    expect(router.push).not.toHaveBeenCalled();
    mockInitial = undefined;
  });

  it("follows the notification that opened the app", async () => {
    jest.mocked(getLastNotificationResponse).mockReturnValueOnce(response("humetria://mark?type=end"));

    await renderHook(() => {
      useNotificationLinks();
    });

    expect(router.push).toHaveBeenCalledWith({ pathname: "/mark", params: { type: "end" } });
  });

  it("opens the screen of a notice of the server by its kind", async () => {
    jest.mocked(getLastNotificationResponse).mockReturnValueOnce(response(undefined, "correction_resolved"));

    await renderHook(() => {
      useNotificationLinks();
    });

    expect(router.push).toHaveBeenCalledWith("/week");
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

describe("the icon's quick actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("follows the action that opened the app from the icon", async () => {
    mockInitial = { id: "vacations", title: "Pedir vacaciones", params: { url: "humetria://vacations/request" } };

    await renderHook(() => {
      useNotificationLinks();
    });

    expect(router.push).toHaveBeenCalledWith("/vacations/request");
    mockInitial = undefined;
  });

  it("follows the action pressed on the icon, and stops listening when it goes", async () => {
    const remove = jest.fn();
    jest.mocked(addListener).mockReturnValueOnce({ remove });
    const { unmount } = await renderHook(() => {
      useNotificationLinks();
    });

    const listener = jest.mocked(addListener).mock.calls[0]?.[0];
    listener?.({ id: "week", title: "Mi semana", params: { url: "humetria://week" } });
    expect(router.push).toHaveBeenCalledWith("/week");

    await unmount();
    expect(remove).toHaveBeenCalled();
  });
});
