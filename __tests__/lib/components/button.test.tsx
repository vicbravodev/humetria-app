import { readableOn } from "../../../lib/contrast";
import { render, renderHook, screen } from "@testing-library/react-native";
import { Platform } from "react-native";

import { Button } from "../../../lib/components/Button";
import { useTheme } from "../../../lib/tokens";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Button", () => {
  it("on iOS draws the secondary step on the page as the canvas: gray fill, the accent's words", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const { result } = await renderHook(useTheme);
    await render(<Button title="Corregir" kind="secondary" onPress={jest.fn()} />);

    expect(screen.getByRole("button", { name: "Corregir" })).toHaveStyle({ backgroundColor: result.current.fill });
    // The accent, lifted only as far as 4.5:1 on the gray fill demands (round 5).
    expect(screen.getByText("Corregir")).toHaveStyle({ color: readableOn(result.current.acc, result.current.fill) });
  });
});
