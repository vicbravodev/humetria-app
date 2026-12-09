import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import type { ReactNode } from "react";

import { Toggle } from "../../../lib/components/Toggle";
import { colors } from "../../../lib/palette";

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

    expect(screen.queryByLabelText(/^swiftui/)).toBeNull();
    await fireEvent(screen.getByLabelText("Recordarme"), "valueChange", false);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("dresses the Android knob in the company's colors too, not the app's own accent", async () => {
    Platform.OS = "android";
    const { rerender } = await render(<Toggle label="Recordarme" value onChange={onChange} />);
    const light = colors.light;

    expect(screen.getByLabelText("Recordarme").props.thumbTintColor).toBe(light.primaryForeground);

    await rerender(<Toggle label="Recordarme" value={false} onChange={onChange} />);
    expect(screen.getByLabelText("Recordarme").props.thumbTintColor).toBe(light.mutedForeground);
  });
});
