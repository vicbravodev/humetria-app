import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../lib/components/Button";
import { fonts, spacing, useTheme } from "../../lib/tokens";

interface DocumentCameraProps {
  onTaken: (uri: string) => void;
  onCancel: () => void;
}

/** The camera to photograph a whole page: the photo stays on the phone until the person sends it. */
export function DocumentCamera({ onTaken, onCancel }: DocumentCameraProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);

  if (permission?.granted !== true) {
    return (
      <View style={[styles.page, { paddingTop: insets.top + spacing.lg, backgroundColor: theme.background }]}>
        <Text style={[styles.text, { color: theme.foreground }]}>Para fotografiar su documento, permita el acceso a la cámara.</Text>
        <Button title="Permitir la cámara" onPress={() => void requestPermission()} />
        <Button title="Cancelar" kind="plain" onPress={onCancel} />
      </View>
    );
  }

  async function take() {
    setBusy(true);
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 0.7 });
      if (photo !== undefined) onTaken(photo.uri);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.camera}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
      <Text style={[styles.aim, { paddingTop: insets.top + spacing.md }]}>Encuadre la hoja completa, con buena luz</Text>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.md }]}>
        <Button title="Tomar foto" disabled={busy} onPress={() => void take()} />
        <Button title="Cancelar" kind="secondary" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: spacing.lg, gap: spacing.md },
  text: { fontSize: 17, lineHeight: 24, fontFamily: fonts.regular },
  camera: { flex: 1, backgroundColor: "#000000", justifyContent: "space-between" },
  aim: { color: "#FFFFFF", fontSize: 17, fontFamily: fonts.semibold, textAlign: "center", paddingHorizontal: spacing.lg },
  bottom: { padding: spacing.lg, gap: spacing.sm },
});
