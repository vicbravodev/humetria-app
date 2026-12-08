import { CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import { useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../lib/components/Button";
import { readInvitation } from "../../lib/invitation-token";
import { fonts, useTheme } from "../../lib/tokens";

/** The camera on the invitation's QR, from the letter or the screen of RH: one reading opens it. */
export default function ScanInvitation() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  // The camera reports the same code many times a second: the first reading is the one.
  const read = useRef(false);

  if (permission?.granted !== true) {
    return (
      <View style={[styles.page, { backgroundColor: theme.background, paddingTop: insets.top + 24 }]}>
        <Text style={[styles.ask, { color: theme.foreground }]}>Para leer el código QR de su invitación, permita el acceso a la cámara.</Text>
        <Button title="Permitir la cámara" onPress={() => void requestPermission()} />
        <Button title="Cancelar" kind="plain" onPress={() => { router.back(); }} />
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
          router.replace({ pathname: "/link-entry", params: readInvitation(data) });
        }}
      />
      <Text style={[styles.aim, { paddingTop: insets.top + 24 }]}>Apunte al código QR de su invitación</Text>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 16 }]}>
        <Button title="Cancelar" kind="secondary" onPress={() => { router.back(); }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 24, gap: 16 },
  ask: { fontSize: 17, lineHeight: 24, fontFamily: fonts.regular },
  camera: { flex: 1, backgroundColor: "#000000", justifyContent: "space-between" },
  aim: { color: "#FFFFFF", fontSize: 22, fontFamily: fonts.semibold, textAlign: "center", paddingHorizontal: 24 },
  bottom: { paddingHorizontal: 24 },
});
