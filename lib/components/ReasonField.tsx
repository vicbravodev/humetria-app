import { Platform, StyleSheet, Text, TextInput, View } from "react-native";

import { spacing, useTheme } from "../tokens";

interface ReasonFieldProps {
  /** What it asks: «Motivo» unless said («¿Por qué se pasó?»). */
  label?: string;
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
  min: number;
  max: number;
}

/** «Motivo»: free text with its limits said, never counted against the person before they write. */
export function ReasonField({ label = "Motivo", value, onChange, placeholder, min, max }: ReasonFieldProps) {
  const theme = useTheme();
  const android = Platform.OS === "android";
  const short = value.trim().length > 0 && value.trim().length < min;

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.mutedForeground }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        multiline
        maxLength={max}
        placeholder={placeholder}
        placeholderTextColor={theme.mutedForeground}
        value={value}
        onChangeText={onChange}
        style={[
          styles.input,
          { color: theme.foreground, backgroundColor: theme.container, borderRadius: android ? 16 : 26 },
          { borderWidth: 1, borderColor: short ? theme.danger : theme.outline },
        ]}
      />
      {short ? <Text style={[styles.help, { color: theme.danger }]}>{`Escriba al menos ${String(min)} letras.`}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { fontSize: 13, fontWeight: "500", marginHorizontal: spacing.md },
  input: { minHeight: 96, padding: spacing.md, fontSize: 17, fontWeight: "400", textAlignVertical: "top" },
  help: { fontSize: 14, fontWeight: "400", marginHorizontal: spacing.md },
});
