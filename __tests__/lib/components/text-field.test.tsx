import { render, screen } from "@testing-library/react-native";
import * as ReactNative from "react-native";
import { StyleSheet, Text } from "react-native";

import { ReasonField } from "../../../lib/components/ReasonField";
import { TextField } from "../../../lib/components/TextField";
import { type BrandedPalette } from "../../../lib/brand";
import { useTheme } from "../../../lib/tokens";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));

afterEach(() => {
  jest.restoreAllMocks();
});

let theme: BrandedPalette | undefined;

/** Reads the palette the fields get, the same one a Sheet paints its background with. */
function Palette() {
  theme = useTheme();
  return <Text>paleta</Text>;
}

function backgroundOf(label: string): unknown {
  const flat: unknown = StyleSheet.flatten(screen.getByLabelText(label).props.style);
  return typeof flat === "object" && flat !== null && "backgroundColor" in flat ? flat.backgroundColor : undefined;
}

// Round of Dec 11 («Sus datos»): on iPhone the fields were the card's color, the same as the Sheet they sit on, so only
// their labels showed, in light and in dark. A field is filled like the system's, a shade off the page and the card.
describe.each(["light", "dark"] as const)("the fields in %s mode", (scheme) => {
  it.each(["ios", "android"] as const)("on %s stand out from the sheet and the card they sit on", async (os) => {
    jest.replaceProperty(ReactNative.Platform, "OS", os);
    jest.spyOn(ReactNative, "useColorScheme").mockReturnValue(scheme);
    await render(
      <>
        <Palette />
        <TextField label="CURP" value="" onChange={jest.fn()} />
        <ReasonField value="" onChange={jest.fn()} placeholder="Explique" min={10} max={500} />
      </>,
    );
    if (theme === undefined) throw new Error("no palette");

    for (const label of ["CURP", "Motivo"]) {
      expect(backgroundOf(label)).toBe(theme.container);
      expect(backgroundOf(label)).not.toBe(theme.card);
      expect(backgroundOf(label)).not.toBe(theme.background);
    }
  });
});

function edgeOf(label: string): { width: unknown; color: unknown } {
  const flat: unknown = StyleSheet.flatten(screen.getByLabelText(label).props.style);
  if (typeof flat !== "object" || flat === null) return { width: undefined, color: undefined };
  return {
    width: "borderWidth" in flat ? flat.borderWidth : undefined,
    color: "borderColor" in flat ? flat.borderColor : undefined,
  };
}

// Staging test of Dec 13: «¿Por qué se pasó?» sits inside «Gastos que incluye», a group painted with the same fill as the
// field, so nothing showed where to write. Every field carries an edge in the outline gray; an error only turns it red.
describe.each(["light", "dark"] as const)("the edge of a field in %s mode", (scheme) => {
  it.each(["ios", "android"] as const)("on %s is the outline gray, one point wide", async (os) => {
    jest.replaceProperty(ReactNative.Platform, "OS", os);
    jest.spyOn(ReactNative, "useColorScheme").mockReturnValue(scheme);
    await render(
      <>
        <Palette />
        <TextField label="CURP" value="" onChange={jest.fn()} />
        <ReasonField value="" onChange={jest.fn()} placeholder="Explique" min={10} max={500} />
      </>,
    );
    if (theme === undefined) throw new Error("no palette");

    for (const label of ["CURP", "Motivo"]) {
      expect(edgeOf(label)).toEqual({ width: 1, color: theme.outline });
    }
  });

  it.each(["ios", "android"] as const)("on %s turns red with an error, at the same width", async (os) => {
    jest.replaceProperty(ReactNative.Platform, "OS", os);
    jest.spyOn(ReactNative, "useColorScheme").mockReturnValue(scheme);
    await render(
      <>
        <Palette />
        <TextField label="CURP" value="" onChange={jest.fn()} error="La CURP no es válida." />
        <ReasonField value="Corto" onChange={jest.fn()} placeholder="Explique" min={10} max={500} />
      </>,
    );
    if (theme === undefined) throw new Error("no palette");

    for (const label of ["CURP", "Motivo"]) {
      expect(edgeOf(label)).toEqual({ width: 1, color: theme.danger });
    }
  });
});

describe("an amount field", () => {
  it("opens the keyboard with the decimal point, for pesos with cents", async () => {
    await render(<TextField label="Monto" value="" onChange={jest.fn()} decimal />);

    expect(screen.getByLabelText("Monto").props.keyboardType).toBe("decimal-pad");
  });
});

describe("ReasonField", () => {
  it("is «Motivo» unless it asks something else", async () => {
    await render(<ReasonField value="" onChange={jest.fn()} placeholder="Explique" min={1} max={500} />);
    expect(screen.getByText("Motivo")).toBeTruthy();
    expect(screen.getByLabelText("Motivo")).toBeTruthy();

    await render(<ReasonField label="¿Por qué se pasó?" value="" onChange={jest.fn()} placeholder="Explique" min={1} max={500} />);
    expect(screen.getByText("¿Por qué se pasó?")).toBeTruthy();
    expect(screen.getByLabelText("¿Por qué se pasó?")).toBeTruthy();
    expect(screen.queryByText("Motivo")).toBeNull();
  });
});
