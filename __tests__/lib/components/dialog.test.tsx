import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { Platform, StyleSheet } from "react-native";

import { brandPalette } from "../../../lib/brand";
import { buttonColor, Dialog, dialogLook } from "../../../lib/components/Dialog";
import { contrast } from "../../../lib/contrast";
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

describe("dialogLook (round 4: the screen behind no longer reads through)", () => {
  const light = brandPalette("light", null, "ios");
  const dark = brandPalette("dark", null, "ios");

  it("paints iPhone's card opaque in the light look, over a veil of 32 %", () => {
    expect(dialogLook(light, false)).toMatchObject({ card: "#FFFFFF", scrim: "rgba(0,0,0,0.32)" });
  });

  it("lifts iPhone's card in the dark look: a gray unlike the cards behind, a hairline and a deeper veil", () => {
    const look = dialogLook(dark, false);
    expect(look.card).not.toBe(dark.card);
    expect(look.edge).not.toBeNull();
    expect(look.scrim).toBe("rgba(0,0,0,0.5)");
  });

  it("writes a filled button in its measured color: the action's «on» color and dark text on the dark look's red", () => {
    expect(dialogLook(dark, false)).toMatchObject({ onPrimary: dark.onAcc, onDanger: "#000000" });
    expect(dialogLook(light, false)).toMatchObject({ onPrimary: light.onAcc, onDanger: "#FFFFFF" });
  });

  it("deepens Android's veil in the dark look so the card stands apart", () => {
    expect(dialogLook(brandPalette("dark", null, "android"), true).scrim).toBe("rgba(0,0,0,0.6)");
  });
});

describe("iPhone's secondary button (round 5: two outlines one inside the other)", () => {
  it("is a text button without fill, so only the step is a capsule inside the card", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await render(<Dialog title="¿Salir de Humetría?" buttons={[{ label: "Cancelar", onPress: jest.fn() }, { label: "Salir", primary: true, onPress: jest.fn() }]} />);

    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveStyle({ backgroundColor: "transparent" });
    expect(screen.getByRole("button", { name: "Salir" })).not.toHaveStyle({ backgroundColor: "transparent" });
  });
});

describe("buttonColor (round 5: 4.22:1 in the dark)", () => {
  it("lifts the text button's color until it reads at 4.5:1 on the dark card", () => {
    const dark = brandPalette("dark", { light: { primary: "#1F4FA3", onPrimary: "#FFFFFF", soft: "#E8EEF8" }, dark: { primary: "#5B86D6", onPrimary: "#000000", soft: "#1E2A40" } }, "ios");
    const look = dialogLook(dark, false);
    expect(contrast(buttonColor(dark, look, { label: "Cancelar", onPress: jest.fn() }, false), look.card)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(buttonColor(dark, look, { label: "Quitar", danger: true, onPress: jest.fn() }, false), look.card)).toBeGreaterThanOrEqual(4.5);
  });
});
