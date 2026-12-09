import { focusManager } from "@tanstack/react-query";
import { AppState, type AppStateStatus } from "react-native";

import { listenToAppFocus } from "../../lib/app-focus";

describe("listenToAppFocus", () => {
  let listeners: ((state: AppStateStatus) => void)[];
  const remove = jest.fn();

  beforeEach(() => {
    listeners = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
      listeners.push(listener);
      return { remove };
    });
    listenToAppFocus();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    focusManager.setFocused(undefined);
  });

  function become(state: AppStateStatus) {
    listeners.forEach((listener) => {
      listener(state);
    });
  }

  // Coming back to the app reads Hoy again: the hours move on, and a session that ended shows it at once (Victor, 2026-12-09).
  it("tells the queries the app came forward, so they read the server again", () => {
    become("background");
    expect(focusManager.isFocused()).toBe(false);

    become("active");
    expect(focusManager.isFocused()).toBe(true);
  });

  it("treats the app half hidden (a call, the control center) as away", () => {
    become("inactive");

    expect(focusManager.isFocused()).toBe(false);
  });
});
