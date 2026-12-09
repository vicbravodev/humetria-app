import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform, Text } from "react-native";

import { Sheet } from "../../../lib/components/Sheet";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));

afterEach(() => {
  jest.restoreAllMocks();
});

function renderSheet(onClose: () => void, onPress: () => void) {
  return render(
    <Sheet title="Corregir martes 1" onClose={onClose} action={{ label: "Enviar", accessibilityLabel: "Enviar a RH", disabled: false, onPress }}>
      <Text>Contenido</Text>
    </Sheet>,
  );
}

describe("Sheet", () => {
  it("on iOS writes «Cancelar» and the step as words across the top", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const onClose = jest.fn();
    await renderSheet(onClose, jest.fn());

    expect(screen.getByText("Cancelar")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("on Android uses Material's bar: an icon to close, the title, the step as a text button", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const onClose = jest.fn();
    const onPress = jest.fn();
    await renderSheet(onClose, onPress);

    expect(screen.queryByText("Cancelar")).toBeNull();
    expect(screen.getByRole("header", { name: "Corregir martes 1" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Enviar a RH" }));
    expect(onClose).toHaveBeenCalled();
    expect(onPress).toHaveBeenCalled();
  });
});
