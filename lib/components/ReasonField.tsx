import { Platform, StyleSheet, Text, TextInput, View } from "react-native";

import { fonts, spacing, useTheme } from "../tokens";

interface ReasonFieldProps {
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
  min: number;
  max: number;
}

/** «Motivo»: free text with its limits said, never counted against the person before they write. */
export function ReasonField({ value, onChange, placeholder, min, max }: ReasonFieldProps) {
  const theme = useTheme();
  const android = Platform.OS === "android";
  const short = value.trim().length > 0 && value.trim().length < min;

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.mutedForeground }]}>Motivo</Text>
      <TextInput
        accessibilityLabel="Motivo"
        multiline
        maxLength={max}
        placeholder={placeholder}
        placeholderTextColor={theme.mutedForeground}
        value={value}
        onChangeText={onChange}
        style={[styles.input, { color: theme.foreground, backgroundColor: android ? theme.container : theme.card, borderRadius: android ? 16 : 26 }]}
      />
      {short ? <Text style={[styles.help, { color: theme.danger }]}>{`Escriba al menos ${String(min)} letras.`}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { fontSize: 13, fontFamily: fonts.medium, marginHorizontal: spacing.md },
  input: { minHeight: 96, padding: spacing.md, fontSize: 17, fontFamily: fonts.regular, textAlignVertical: "top" },
  help: { fontSize: 14, fontFamily: fonts.regular, marginHorizontal: spacing.md },
});
