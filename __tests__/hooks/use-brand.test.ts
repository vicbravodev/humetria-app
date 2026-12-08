import AsyncStorage from "@react-native-async-storage/async-storage";

import { restoreBrand, useBrand } from "../../hooks/use-brand";
import type { HomeCompany } from "../../types/worker";

jest.mock("@react-native-async-storage/async-storage", () => {
  const store = new Map<string, string>();
  return {
    getItem: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      store.set(key, value);
      return Promise.resolve();
    }),
    removeItem: jest.fn((key: string) => {
      store.delete(key);
      return Promise.resolve();
    }),
  };
});

const ALBA: HomeCompany = {
  name: "Alba del Bajío",
  initials: "AB",
  logo: { url: "https://humetria.test/alba.png", width: 120, height: 32 },
  logoDark: null,
  colors: {
    light: { primary: "#1f4fa3", onPrimary: "#ffffff", soft: "#e8eef8" },
    dark: { primary: "#9db8f0", onPrimary: "#0f1716", soft: "#1b2a45" },
  },
};

beforeEach(async () => {
  await useBrand.getState().forget();
});

describe("useBrand", () => {
  it("dresses the app in the company the server names, and keeps it for the next opening", async () => {
    await useBrand.getState().remember(ALBA);
    expect(useBrand.getState().colors).toEqual(ALBA.colors);

    useBrand.setState({ company: null, colors: null });
    await restoreBrand();

    expect(useBrand.getState().company).toEqual(ALBA);
    expect(useBrand.getState().colors).toEqual(ALBA.colors);
  });

  it("looks like Humetría again when the phone is left", async () => {
    await useBrand.getState().remember(ALBA);
    await useBrand.getState().forget();
    await restoreBrand();

    expect(useBrand.getState().colors).toBeNull();
    expect(AsyncStorage.removeItem).toHaveBeenCalled();
  });

  it("ignores a saved look it does not understand", async () => {
    await AsyncStorage.setItem("brand", "{\"name\":3}");
    await restoreBrand();

    expect(useBrand.getState().company).toBeNull();
  });
});
