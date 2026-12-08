import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { fonts, MIN_TOUCH_TARGET, useTheme } from "../tokens";

interface RadioPillsProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}

/** One answer of a few, none chosen until the person chooses: chips that wrap, as Material's filter chips. */
export function RadioPills<T extends string>({ options, value, onChange }: RadioPillsProps<T>) {
  const theme = useTheme();
  const android = Platform.OS === "android";

  return (
    <View accessibilityRole="radiogroup" style={styles.group}>
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked }}
            onPress={() => {
              onChange(option.value);
            }}
            style={[
              styles.pill,
              checked
                ? { backgroundColor: android ? theme.secondaryContainer : theme.primary, borderColor: android ? theme.secondaryContainer : theme.primary }
                : { borderColor: theme.separator, backgroundColor: android ? "transparent" : theme.card },
            ]}
          >
            <Text style={[styles.label, { color: checked && !android ? theme.primaryForeground : theme.foreground, fontFamily: checked ? fonts.semibold : fonts.regular }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { minHeight: MIN_TOUCH_TARGET, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, justifyContent: "center" },
  label: { fontSize: 15 },
});
