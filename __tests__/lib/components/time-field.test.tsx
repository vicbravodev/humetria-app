import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Platform } from "react-native";

import { TimeField, TimeWheel } from "../../../lib/components/TimeField";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));

interface PickerProps {
  selection?: Date;
  initialDate?: string | null;
  onDateChange?: (date: Date) => void;
  onDateSelected?: (date: Date) => void;
  onDismissRequest?: () => void;
}

jest.mock("@expo/ui/swift-ui", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
  Host: ({ children }: { children: ReactNode }) => children,
  DatePicker: ({ selection, onDateChange }: PickerProps) => (
    <Pressable accessibilityLabel="ios-picker" onPress={() => onDateChange?.(new Date(2000, 0, 1, 7, 30))}>
      <Text>{selection === undefined ? "" : `${String(selection.getHours())}:${String(selection.getMinutes())}`}</Text>
    </Pressable>
  ),
  };
});
jest.mock("@expo/ui/jetpack-compose", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
  Host: ({ children }: { children: ReactNode }) => children,
  TimePickerDialog: ({ initialDate, onDateSelected, onDismissRequest }: PickerProps) => (
    <>
      <Text>{`dialog ${initialDate ?? ""}`}</Text>
      <Pressable accessibilityLabel="android-pick" onPress={() => onDateSelected?.(new Date(2000, 0, 1, 18, 5))} />
      <Pressable accessibilityLabel="android-dismiss" onPress={() => onDismissRequest?.()} />
    </>
  ),
  };
});

const originalOS = Platform.OS;
afterEach(() => {
  Platform.OS = originalOS;
});

describe("TimeField", () => {
  it("on iOS shows the hour on a chip and hands the wheel to its row", async () => {
    Platform.OS = "ios";
    const onSelect = jest.fn();
    await render(<TimeField label="Entrada" value="09:14" usual="09:00" onChange={jest.fn()} onSelect={onSelect} />);

    expect(screen.getByText("Entrada")).toBeTruthy();
    expect(screen.getByText("9:14")).toBeTruthy();
    expect(screen.queryByLabelText("ios-picker")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Entrada, 9:14. Cambiar la hora" }));
    expect(onSelect).toHaveBeenCalled();
  });

  it("on iOS says which row the wheel is turning", async () => {
    Platform.OS = "ios";
    await render(<TimeField label="Salida" value="18:00" usual="18:00" selected onChange={jest.fn()} onSelect={jest.fn()} />);

    expect(screen.getByRole("button", { name: "Salida, 18:00. Cambiar la hora" })).toBeSelected();
  });

  it("the wheel turns the hour in 24 hours, as the time clock", async () => {
    Platform.OS = "ios";
    const onChange = jest.fn();
    await render(<TimeWheel label="Entrada" value="09:14" usual="09:00" onChange={onChange} />);

    expect(screen.getByText("9:14")).toBeTruthy();
    expect(screen.getByText("Reloj de 24 horas, como el checador.")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("ios-picker"));
    expect(onChange).toHaveBeenCalledWith("07:30");
  });

  it("on Android opens the Material clock dialog from the row and keeps what was chosen", async () => {
    Platform.OS = "android";
    const onChange = jest.fn();
    await render(<TimeField label="Salida" value="18:00" usual="18:00" onChange={onChange} />);

    expect(screen.queryByText(/^dialog/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Salida, 18:00. Cambiar la hora" }));
    expect(screen.getByText(/^dialog 2000-01-01T/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("android-pick"));
    expect(onChange).toHaveBeenCalledWith("18:05");
    expect(screen.queryByText(/^dialog/)).toBeNull();
  });

  it("on Android closing the dialog changes nothing", async () => {
    Platform.OS = "android";
    const onChange = jest.fn();
    await render(<TimeField label="Salida" value="" usual="18:00" onChange={onChange} />);

    expect(screen.getByText("Sin hora")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Salida, sin hora. Cambiar la hora" }));
    await fireEvent.press(screen.getByLabelText("android-dismiss"));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByText(/^dialog/)).toBeNull();
  });

  it("shows what changes struck through beside the new hour (canvas «Corregir un día»)", async () => {
    Platform.OS = "android";
    await render(<TimeField label="Entrada" value="09:00" usual="09:00" was="09:14" onChange={jest.fn()} />);

    expect(screen.getByText("9:14")).toHaveStyle({ textDecorationLine: "line-through" });
    expect(screen.getByRole("button", { name: "Entrada, 9:00, antes 9:14. Cambiar la hora" })).toBeTruthy();
  });

  it("strikes a dash for an hour that is new, on iPhone too", async () => {
    Platform.OS = "ios";
    await render(<TimeField label="Salida a comer" value="14:00" usual="14:00" was={null} onChange={jest.fn()} />);

    expect(screen.getByText("—")).toHaveStyle({ textDecorationLine: "line-through" });
  });

  it("strikes nothing for an hour that stays as it was", async () => {
    Platform.OS = "ios";
    await render(<TimeField label="Entrada" value="09:14" usual="09:00" was="09:14" onChange={jest.fn()} />);

    expect(screen.queryByText("—")).toBeNull();
    expect(screen.getAllByText("9:14")).toHaveLength(1);
  });
});
