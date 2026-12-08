import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import type { ReactNode } from "react";

import { Toggle } from "../../../lib/components/Toggle";

interface SwiftToggleProps {
  label?: string;
  isOn?: boolean;
  onIsOnChange?: (isOn: boolean) => void;
}

jest.mock("@expo/ui/swift-ui", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Host: ({ children }: { children: ReactNode }) => children,
    Toggle: ({ label, isOn, onIsOnChange }: SwiftToggleProps) => (
      <Pressable accessibilityLabel={`swiftui ${label ?? ""}`} onPress={() => onIsOnChange?.(isOn !== true)}>
        <Text>{isOn === true ? "on" : "off"}</Text>
      </Pressable>
    ),
  };
});
jest.mock("@expo/ui/swift-ui/modifiers", () => ({ labelsHidden: jest.fn(), tint: jest.fn(), disabled: jest.fn() }));

const originalOS = Platform.OS;
const onChange = jest.fn();

afterEach(() => {
  Platform.OS = originalOS;
  jest.clearAllMocks();
});

describe("Toggle", () => {
  it("is SwiftUI's own switch on iPhone, centered on its row", async () => {
    Platform.OS = "ios";
    await render(<Toggle label="Recordarme" value={false} onChange={onChange} />);

    await fireEvent.press(screen.getByLabelText("swiftui Recordarme"));

    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("is the platform's switch on Android", async () => {
    Platform.OS = "android";
    await render(<Toggle label="Recordarme" value onChange={onChange} />);

    expect(screen.getByRole("switch", { name: "Recordarme" })).toBeTruthy();
    await fireEvent(screen.getByRole("switch"), "valueChange", false);
    expect(onChange).toHaveBeenCalledWith(false);
  });
});
