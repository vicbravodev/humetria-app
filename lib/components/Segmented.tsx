import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { fonts, useTheme } from "../tokens";

interface SegmentedProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** Two or three ways of the same thing: iOS's segmented control, Material's segmented buttons. */
export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
  const theme = useTheme();
  const android = Platform.OS === "android";

  return (
    <View accessibilityRole="tablist" style={[styles.bar, android ? { borderWidth: 1, borderColor: theme.mutedForeground } : { backgroundColor: theme.separator }]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              onChange(option.value);
            }}
            style={[styles.segment, selected ? { backgroundColor: android ? theme.secondaryContainer : theme.card } : null]}
          >
            <Text style={[styles.label, { color: selected ? theme.foreground : theme.mutedForeground, fontFamily: selected ? fonts.semibold : fonts.regular }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", padding: 3, borderRadius: 999 },
  segment: { flex: 1, minHeight: 40, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 15 },
});
