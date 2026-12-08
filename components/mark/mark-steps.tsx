import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";

import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import type { Confirmation } from "../../lib/mark-confirm";
import { fonts, spacing, useTheme } from "../../lib/tokens";

export function ConfirmStep({ confirmation, onConfirm, onCancel }: { confirmation: Confirmation; onConfirm: () => void; onCancel: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.sheet, { backgroundColor: theme.card, borderRadius: Platform.OS === "android" ? 28 : 40 }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>{confirmation.title}</Text>
      <Text style={[styles.body, { color: theme.mutedForeground }]}>{confirmation.body}</Text>
      <Button title={confirmation.confirm} onPress={onConfirm} />
      <Button title="No, volver" kind="plain" onPress={onCancel} />
    </View>
  );
}

function Check({ label, state }: { label: string; state: "done" | "working" }) {
  const theme = useTheme();
  return (
    <View style={styles.check}>
      {state === "done" ? <Icon name={ICONS.check} color={theme.primary} size={22} /> : <ActivityIndicator color={theme.primary} />}
      <Text style={[styles.checkLabel, { color: theme.foreground }]}>{label}</Text>
      <Text style={[styles.checkState, { color: theme.mutedForeground }]}>{state === "done" ? "Listo" : "Buscando…"}</Text>
    </View>
  );
}

export function VerifyingStep({ withCode, located }: { withCode: boolean; located: boolean | null }) {
  const theme = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={[styles.sheet, { backgroundColor: theme.card, borderRadius: Platform.OS === "android" ? 28 : 40 }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>Verificando</Text>
      {withCode ? <Check label="Código del centro" state="done" /> : null}
      <Check label="Su ubicación" state={located === null ? "working" : "done"} />
      <Check label="Su llave" state="working" />
    </View>
  );
}

export function RefusedStep({ message, onBack }: { message: string; onBack: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.sheet, { backgroundColor: theme.card, borderRadius: Platform.OS === "android" ? 28 : 40 }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>No se registró la marca</Text>
      <Text style={[styles.body, { color: theme.foreground }]}>{message}</Text>
      <Button title="Volver" onPress={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { padding: 24, gap: spacing.md, margin: 8 },
  title: { fontSize: 22, fontFamily: fonts.semibold },
  body: { fontSize: 16, lineHeight: 23, fontFamily: fonts.regular },
  check: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 36 },
  checkLabel: { flex: 1, fontSize: 17, fontFamily: fonts.regular },
  checkState: { fontSize: 15, fontFamily: fonts.regular },
});
