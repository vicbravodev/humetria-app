import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "../../lib/components/Button";
import { TextField } from "../../lib/components/TextField";
import { beneficiariesTotal, type BeneficiaryRow } from "../../lib/onboarding-form";
import { MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";

interface BeneficiariesFieldsProps {
  rows: BeneficiaryRow[];
  errors: Record<string, string>;
  onChange: (rows: BeneficiaryRow[]) => void;
}

function Row({ row, index, errors, onChange, onRemove }: { row: BeneficiaryRow; index: number; errors: Record<string, string>; onChange: (row: BeneficiaryRow) => void; onRemove: () => void }) {
  const theme = useTheme();
  const key = `beneficiaries.${String(index)}`;
  const who = `de la persona ${String(index + 1)}`;
  return (
    <View testID={`beneficiary-${String(index + 1)}`} style={[styles.row, { backgroundColor: theme.card }, Platform.OS === "android" ? null : { borderWidth: 1, borderColor: theme.border }]}>
      <TextField label="Nombre" accessibilityLabel={`Nombre ${who}`} value={row.name} error={errors[`${key}.name`]} onChange={(name) => {
        onChange({ ...row, name });
      }} />
      <View style={styles.pair}>
        <View style={styles.relationship}>
          <TextField label="Parentesco" accessibilityLabel={`Parentesco ${who}`} value={row.relationship} error={errors[`${key}.relationship`]} onChange={(relationship) => {
            onChange({ ...row, relationship });
          }} />
        </View>
        <View style={styles.percent}>
          <TextField label="%" accessibilityLabel={`Porcentaje ${who}`} numeric maxLength={3} value={row.percent} error={errors[`${key}.percent`]} onChange={(percent) => {
            onChange({ ...row, percent });
          }} />
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Quitar a ${row.name.trim() === "" ? "esta persona" : row.name.trim()}`} onPress={onRemove} style={styles.remove}>
        <Text style={[styles.removeText, { color: theme.danger }]}>Quitar</Text>
      </Pressable>
    </View>
  );
}

/** «Sus beneficiarios» (art. 501): who receives what is owed to the person, with shares that add up to 100. */
export function BeneficiariesFields({ rows, errors, onChange }: BeneficiariesFieldsProps) {
  const theme = useTheme();
  const total = beneficiariesTotal(rows);
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>Sus beneficiarios</Text>
      <Text style={[styles.body, { color: theme.mutedForeground }]}>Quién recibe su salario y prestaciones pendientes si usted fallece (art. 501). Los porcentajes deben sumar 100 %.</Text>
      {rows.map((row, index) => (
        <Row
          key={index}
          row={row}
          index={index}
          errors={errors}
          onChange={(changed) => {
            onChange(rows.map((current, at) => (at === index ? changed : current)));
          }}
          onRemove={() => {
            onChange(rows.filter((_, at) => at !== index));
          }}
        />
      ))}
      {rows.length > 0 ? <Text style={[styles.total, { color: total === 100 ? theme.foreground : theme.warningForeground }]}>{`Suman ${String(total)} %`}</Text> : null}
      {errors["beneficiaries"] === undefined ? null : <Text style={[styles.body, { color: theme.danger }]}>{errors["beneficiaries"]}</Text>}
      <Button title="Agregar otra persona" kind="secondary" onPress={() => {
        onChange([...rows, { name: "", relationship: "", percent: rows.length === 0 ? "100" : "" }]);
      }} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  title: { fontSize: 20, fontWeight: "600" },
  body: { fontSize: 15, fontWeight: "400", lineHeight: 21 },
  row: { padding: 12, borderRadius: 20, gap: 10 },
  pair: { flexDirection: "row", gap: 10 },
  relationship: { flex: 1 },
  percent: { width: 88 },
  remove: { minHeight: MIN_TOUCH_TARGET, justifyContent: "center", alignSelf: "flex-end", paddingHorizontal: 8 },
  removeText: { fontSize: 16, fontWeight: "500" },
  total: { fontSize: 16, fontWeight: "600" },
});
