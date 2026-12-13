import { Platform, StyleSheet, Text, TextInput, View } from "react-native";

import { spacing, useTheme } from "../tokens";

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (text: string) => void;
  error?: string | undefined;
  /** What a reader hears, when the label on screen is shorter («Nombre» of the second person). */
  accessibilityLabel?: string;
  capitals?: boolean;
  numeric?: boolean;
  /** An amount with cents: the keyboard with the decimal point. */
  decimal?: boolean;
  multiline?: boolean;
  maxLength?: number;
}

/**
 * A labelled field, filled like the system's: what the server refused is said under it. The fill is the container shade on
 * both platforms: on iPhone the card's color made it vanish on a Sheet or a card, in light and dark. Its edge is the outline
 * gray, so it still shows inside a group painted with the same fill («Gastos que incluye»); an error only turns it red.
 */
export function TextField({ label, value, onChange, error, accessibilityLabel, capitals = false, numeric = false, decimal = false, multiline = false, maxLength }: TextFieldProps) {
  const theme = useTheme();
  const android = Platform.OS === "android";

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.mutedForeground }]}>{label}</Text>
      <TextInput
        accessibilityLabel={accessibilityLabel ?? label}
        autoCapitalize={capitals ? "characters" : "sentences"}
        autoCorrect={!capitals && !numeric && !decimal}
        keyboardType={decimal ? "decimal-pad" : numeric ? "number-pad" : "default"}
        multiline={multiline}
        {...(maxLength === undefined ? {} : { maxLength })}
        value={value}
        onChangeText={onChange}
        style={[
          styles.input,
          multiline ? styles.multiline : null,
          { color: theme.foreground, backgroundColor: theme.container, borderRadius: android ? 16 : 14 },
          { borderWidth: 1, borderColor: error === undefined ? theme.outline : theme.danger },
        ]}
      />
      {error === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: "500", marginHorizontal: spacing.md },
  input: { minHeight: 48, paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 17, fontWeight: "400" },
  multiline: { minHeight: 80, textAlignVertical: "top" },
  error: { fontSize: 14, fontWeight: "400", marginHorizontal: spacing.md },
});
