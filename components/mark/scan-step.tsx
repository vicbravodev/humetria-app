import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../lib/components/Button";
import { fonts, spacing, useTheme } from "../../lib/tokens";

interface ScanStepProps {
  markName: string;
  center: string | null;
  problem: string | null;
  onScanned: (value: string) => void;
  onRetry: () => void;
  onCancel: () => void;
}

/** The camera, only while the person reads the code of their center's screen: one reading, then it closes. */
export function ScanStep({ markName, center, problem, onScanned, onRetry, onCancel }: ScanStepProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  // The camera reports the same code many times a second: the first reading is the one.
  const read = useRef(false);

  if (problem !== null) {
    return (
      <View style={[styles.page, { paddingTop: insets.top + spacing.lg }]}>
        <Text style={[styles.problem, { color: theme.foreground }]}>{problem}</Text>
        <Button title="Leer de nuevo" onPress={() => {
          read.current = false;
          onRetry();
        }} />
        <Button title="Cancelar" kind="plain" onPress={onCancel} />
      </View>
    );
  }

  if (permission?.granted !== true) {
    return (
      <View style={[styles.page, { paddingTop: insets.top + spacing.lg }]}>
        <Text style={[styles.problem, { color: theme.foreground }]}>Para leer el código QR de su centro, permita el acceso a la cámara.</Text>
        <Button title="Permitir la cámara" onPress={() => void requestPermission()} />
        <Button title="Cancelar" kind="plain" onPress={onCancel} />
      </View>
    );
  }

  return (
    <View style={styles.camera}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={({ data }) => {
          if (read.current) return;
          read.current = true;
          onScanned(data);
        }}
      />
      <View style={[styles.top, { paddingTop: insets.top + spacing.md }]}>
        <Text style={styles.markName}>{markName}</Text>
        <Text style={styles.aim}>Apunte al código QR de su centro</Text>
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.md }]}>
        {center !== null ? <Text style={styles.where}>Está en {center}</Text> : null}
        <Text style={styles.hint}>Su ubicación se toma solo al marcar</Text>
        <Button title="Cancelar" kind="secondary" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: spacing.lg, gap: spacing.md },
  problem: { fontSize: 17, lineHeight: 24, fontFamily: fonts.regular },
  camera: { flex: 1, backgroundColor: "#000000", justifyContent: "space-between" },
  top: { alignItems: "center", gap: spacing.xs, padding: spacing.md },
  bottom: { padding: spacing.lg, gap: spacing.sm },
  markName: { color: "#FFFFFF", fontSize: 15, fontFamily: fonts.medium },
  aim: { color: "#FFFFFF", fontSize: 22, fontFamily: fonts.semibold, textAlign: "center" },
  where: { color: "#FFFFFF", fontSize: 17, fontFamily: fonts.semibold, textAlign: "center" },
  hint: { color: "#FFFFFFCC", fontSize: 14, fontFamily: fonts.regular, textAlign: "center" },
});
