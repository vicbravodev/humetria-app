import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance } from "react-native";

import { chooseLook, LOOK_NAMES, restoreLook } from "../../lib/appearance";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

let applied: jest.SpyInstance;

beforeEach(async () => {
  await AsyncStorage.clear();
  applied = jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => undefined);
});

describe("appearance", () => {
  it("follows the phone by default", async () => {
    await expect(restoreLook()).resolves.toBe("auto");
    expect(applied).toHaveBeenCalledWith("auto");
  });

  it("keeps the person's choice and applies it again when the app opens", async () => {
    await chooseLook("dark");
    expect(applied).toHaveBeenLastCalledWith("dark");
    applied.mockClear();

    await expect(restoreLook()).resolves.toBe("dark");
    expect(applied).toHaveBeenCalledWith("dark");
  });

  it("ignores something it does not know and follows the phone", async () => {
    await AsyncStorage.setItem("appearance", "sepia");

    await expect(restoreLook()).resolves.toBe("auto");
  });

  it("names each choice as the canvas does", () => {
    expect(LOOK_NAMES).toEqual({ auto: "Automática", light: "Clara", dark: "Oscura" });
  });
});
