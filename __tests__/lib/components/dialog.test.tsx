import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { Platform, StyleSheet } from "react-native";

import { Dialog } from "../../../lib/components/Dialog";
import { warningFeel } from "../../../lib/feel";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("../../../lib/feel", () => ({ warningFeel: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
});

describe("Dialog", () => {
  it("warns with a vibration when it asks to erase something (canvas DsMovimiento)", async () => {
    await render(<Dialog title="¿Descartar la corrección?" buttons={[{ label: "Seguir", onPress: jest.fn() }, { label: "Descartar", danger: true, onPress: jest.fn() }]} />);

    expect(screen.getByText("¿Descartar la corrección?")).toBeTruthy();
    expect(warningFeel).toHaveBeenCalledTimes(1);
  });

  it("opens quietly when nothing is erased", async () => {
    await render(<Dialog title="¿Terminar su jornada?" buttons={[{ label: "Cancelar", onPress: jest.fn() }, { label: "Terminar", primary: true, onPress: jest.fn() }]} />);

    expect(warningFeel).not.toHaveBeenCalled();
  });
});

describe("Dialog buttons that do not fit side by side", () => {
  const buttons = [
    { label: "Seguir corrigiendo", onPress: jest.fn() },
    { label: "Descartar", danger: true, primary: true, onPress: jest.fn() },
  ];

  async function measure(row: number, labels: readonly number[]) {
    await fireEvent(screen.getByTestId("dialog-buttons"), "layout", { nativeEvent: { layout: { width: row, height: 48, x: 0, y: 0 } } });
    for (const [index, width] of labels.entries()) {
      await fireEvent(screen.getByTestId(`dialog-measure-${String(index)}`, { includeHiddenElements: true }), "layout", { nativeEvent: { layout: { width, height: 22, x: 0, y: 0 } } });
    }
  }

  it("keeps two equal capsules side by side when both labels fit (iPhone)", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await render(<Dialog title="¿Salir de Humetría?" buttons={[{ label: "Cancelar", onPress: jest.fn() }, { label: "Salir", primary: true, onPress: jest.fn() }]} />);
    await measure(289, [70, 40]);

    expect(StyleSheet.flatten(screen.getByTestId("dialog-buttons").props.style)).toMatchObject({ flexDirection: "row" });
  });

  it("stacks the capsules, the step first and Cancel last, instead of breaking a label in two lines (iPhone)", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await render(<Dialog title="¿Descartar la corrección?" buttons={buttons} />);
    await measure(289, [152, 80]);

    expect(StyleSheet.flatten(screen.getByTestId("dialog-buttons").props.style)).toMatchObject({ flexDirection: "column" });
    const order = screen.getAllByText(/^(Descartar|Seguir corrigiendo)$/).map((label) => String(label.props.children));
    expect(order).toEqual(["Descartar", "Seguir corrigiendo"]);
  });

  it("stacks Material's text buttons at the end when they do not fit in one row (Android)", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await render(<Dialog title="¿Descartar la corrección?" buttons={buttons} />);
    await measure(264, [140, 70]);

    expect(StyleSheet.flatten(screen.getByTestId("dialog-buttons").props.style)).toMatchObject({ flexDirection: "column", alignItems: "flex-end" });
  });

  it("never breaks a label into two lines", async () => {
    await render(<Dialog title="¿Descartar la corrección?" buttons={buttons} />);

    for (const button of screen.getAllByRole("button")) {
      expect(within(button).getByText(/./).props.numberOfLines).toBe(1);
    }
  });
});
