import { Host, Toggle as SwiftToggle } from "@expo/ui/swift-ui";
import { disabled as disable, labelsHidden, tint } from "@expo/ui/swift-ui/modifiers";
import { Platform, Switch } from "react-native";

import { useTheme } from "../tokens";

interface ToggleProps {
  /** Said by VoiceOver and TalkBack; the row shows its own title. */
  label: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}

/**
 * The platform's switch. iOS draws SwiftUI's own: React Native's switch keeps the old size and, since iOS 26, sits higher than
 * the middle of its row.
 */
export function Toggle({ label, value, disabled = false, onChange }: ToggleProps) {
  const theme = useTheme();
  if (Platform.OS === "ios") {
    return (
      <Host matchContents>
        <SwiftToggle label={label} isOn={value} onIsOnChange={onChange} modifiers={[labelsHidden(), tint(theme.acc), disable(disabled)]} />
      </Host>
    );
  }
  // Android paints the knob with the app's own accent unless told: with a company's color it read as two brands at once.
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      disabled={disabled}
      // Off: Material's outline tones, so the track reads on a white card (the fill tone vanished there).
      trackColor={{ true: theme.acc, false: theme.line }}
      thumbColor={value ? theme.onAcc : theme.ink3}
      onValueChange={onChange}
    />
  );
}
