import type { ReactNode } from "react";
import { Linking, Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { spacing, useTheme } from "../../lib/tokens";

interface CameraAskProps {
  reason: string;
  /** False once the person said no for good: the phone no longer shows its question, only its settings can. */
  canAsk: boolean;
  onAllow: () => void;
  onCancel: () => void;
  /** Other ways on without the camera, only once the phone no longer asks (never beside «Continuar»). */
  extras?: ReactNode;
}

/**
 * Before the camera: why it is needed, centered, and the one step on (the phone's question or its settings).
 * Neutral words only: App Review 5.1.1(iv) rejects a screen that pushes the person to allow it. While the phone can still
 * ask, «Continuar» is the only button: Apple's pre-alert rule allows no way to leave before the phone's own question, where
 * the person can say no. Once it said no for good, the settings and a way out.
 */
export function CameraAsk({ reason, canAsk, onAllow, onCancel, extras = null }: CameraAskProps) {
  const theme = useTheme();
  const settingsPath = Platform.OS === "android"
    ? "Actívela en los ajustes del teléfono, en Permisos, Cámara."
    : "Actívela en Ajustes, en Humetría, Cámara.";
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, {
      backgroundColor: Platform.OS === "android" ? theme.surface : theme.background,
      paddingTop: insets.top + spacing.lg,
      paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.md,
    }]}>
      <View style={styles.middle}>
        <View style={[styles.badge, { backgroundColor: theme.accent }]}>
          <Icon name={ICONS.camera} color={theme.primary} size={34} />
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>Uso de la cámara</Text>
        <Text style={[styles.body, { color: theme.mutedForeground }]}>{reason}</Text>
        {canAsk ? null : (
          <Text style={[styles.body, { color: theme.mutedForeground }]}>{settingsPath}</Text>
        )}
      </View>
      <View style={styles.actions}>
        {canAsk ? <Button title="Continuar" onPress={onAllow} /> : (
          <>
            <Button title="Abrir ajustes" onPress={() => void Linking.openSettings()} />
            {extras}
            <Button title="Cancelar" kind="plain" onPress={onCancel} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: spacing.lg },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },
  badge: { width: 80, height: 80, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 24, lineHeight: 30, fontWeight: "600", textAlign: "center" },
  body: { fontSize: 16, lineHeight: 23, fontWeight: "400", textAlign: "center", maxWidth: 320 },
  actions: { gap: spacing.sm },
});
