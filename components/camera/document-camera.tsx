import { CameraView, useCameraPermissions } from "expo-camera";
import { type ReactNode, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CameraAsk } from "./camera-ask";
import { Button } from "../../lib/components/Button";
import { spacing } from "../../lib/tokens";

interface DocumentCameraProps {
  /** Why the camera, before the phone's question: what this screen photographs. */
  reason: string;
  /** How to frame the photo, over the camera. */
  aim: string;
  /** The photo on disk, with its size: a receipt checks its pixels against the server's limit. */
  onTaken: (uri: string, size: { width: number; height: number }) => void;
  onCancel: () => void;
  /**
   * Other ways on, under the shutter (Fotos · Factura XML · Agregar comprobante después): once the camera works, or once the
   * phone no longer asks; never before its question, where «Continuar» is the only button (App Review 5.1.1(iv)).
   */
  extras?: ReactNode;
}

/** The camera to photograph a whole page (a document, a receipt): the photo stays on the phone until the person sends it. */
export function DocumentCamera({ reason, aim, onTaken, onCancel, extras = null }: DocumentCameraProps) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);

  if (permission?.granted !== true) {
    return (
      <CameraAsk
        reason={reason}
        canAsk={permission?.canAskAgain !== false}
        onAllow={() => void requestPermission()}
        onCancel={onCancel}
        extras={extras}
      />
    );
  }

  async function take() {
    setBusy(true);
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 0.7 });
      if (photo !== undefined) onTaken(photo.uri, { width: photo.width, height: photo.height });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.camera}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
      <Text style={[styles.aim, { paddingTop: insets.top + spacing.md }]}>{aim}</Text>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.md }]}>
        <Button title="Tomar foto" disabled={busy} onPress={() => void take()} />
        {extras}
        <Button title="Cancelar" kind="secondary" glass onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  camera: { flex: 1, backgroundColor: "#000000", justifyContent: "space-between" },
  aim: { color: "#FFFFFF", fontSize: 17, fontWeight: "600", textAlign: "center", paddingHorizontal: spacing.lg },
  bottom: { padding: spacing.lg, gap: spacing.sm },
});
