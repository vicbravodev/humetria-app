import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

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

describe("Sheet's iPhone bar with XXL text (round 5: «Cancelar» stuck to the title)", () => {
  it("caps the bar's words as the system's bar does, and keeps them on one line", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await renderSheet(jest.fn(), jest.fn());

    for (const word of ["Cancelar", "Corregir martes 1", "Enviar"]) {
      const text = screen.getByText(word);
      expect(text.props.maxFontSizeMultiplier).toBe(1.3);
      expect(text.props.numberOfLines).toBe(1);
    }
  });
});

it("shrinks a long title on iPhone before cutting it, so the day's number stays (round 6)", async () => {
  jest.replaceProperty(Platform, "OS", "ios");
  await renderSheet(jest.fn(), jest.fn());

  const title = screen.getByText("Corregir martes 1");
  expect(title.props.adjustsFontSizeToFit).toBe(true);
  expect(title.props.minimumFontScale).toBe(0.7);
});

describe("Sheet's top under the status bar (full-screen «Nuevo gasto» and «Un gasto»)", () => {
  const frame = { x: 0, y: 0, width: 393, height: 852 };
  const NOTCH = { frame, insets: { top: 59, left: 0, right: 0, bottom: 34 } };

  async function renderIn(fullScreen: boolean) {
    jest.replaceProperty(Platform, "OS", "ios");
    await render(
      <SafeAreaProvider initialMetrics={NOTCH}>
        <Sheet fullScreen={fullScreen} title="Nuevo gasto" onClose={jest.fn()}>
          <Text>Contenido</Text>
        </Sheet>
      </SafeAreaProvider>,
    );
  }

  it("over the whole screen keeps «Cancelar» and the title below the clock and the Dynamic Island", async () => {
    await renderIn(true);
    expect(screen.getByTestId("sheet")).toHaveStyle({ paddingTop: 59 });
  });

  it("as the system's page sheet adds nothing on top: the system already sits it below the status bar", async () => {
    await renderIn(false);
    expect(screen.getByTestId("sheet")).toHaveStyle({ paddingTop: 0 });
  });
});
