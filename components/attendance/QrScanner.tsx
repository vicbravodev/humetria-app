import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";

import { BodyText } from "../../lib/components/BodyText";
import { OutlineButton } from "../../lib/components/OutlineButton";
import { PrimaryButton } from "../../lib/components/PrimaryButton";
import { radius, spacing } from "../../lib/tokens";

interface QrScannerProps {
  onScanned: (data: string) => void;
  onCancel: () => void;
}

/** The camera, only while the person reads the code of their center's screen: one reading, then it closes. */
export function QrScanner({ onScanned, onCancel }: QrScannerProps) {
  const [permission, requestPermission] = useCameraPermissions();
  // The camera reports the same code many times a second: the first reading is the one.
  const read = useRef(false);

  if (permission?.granted !== true) {
    return (
      <View style={styles.container}>
        <BodyText>Para leer el código QR de su centro, permita el acceso a la cámara.</BodyText>
        <PrimaryButton title="Permitir la cámara" onPress={() => void requestPermission()} />
        <OutlineButton title="Cancelar" onPress={onCancel} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <BodyText>Apunte la cámara al código QR de la pantalla de su centro.</BodyText>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={({ data }) => {
          if (read.current) return;
          read.current = true;
          onScanned(data);
        }}
      />
      <OutlineButton title="Cancelar" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  camera: { aspectRatio: 1, borderRadius: radius.lg, overflow: "hidden" },
});
