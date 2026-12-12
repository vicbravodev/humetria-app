import { CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import { useRef } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../lib/components/Button";
import { CameraAsk } from "../../components/camera/camera-ask";
import { readInvitation, signupLinkUrl } from "../../lib/invitation-token";

/**
 * The camera on the invitation's QR, from the letter or the screen of RH: one reading opens it. A signup poster's QR is
 * no invitation: its page opens in the browser, where the person asks to be registered, and the camera closes.
 */
export default function ScanInvitation() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  // The camera reports the same code many times a second: the first reading is the one.
  const read = useRef(false);

  if (permission?.granted !== true) {
    return (
      <CameraAsk
        reason="Para leer el código QR de su invitación. Solo usa la cámara mientras lo lee."
        canAsk={permission?.canAskAgain !== false}
        onAllow={() => void requestPermission()}
        onCancel={() => { router.back(); }}
      />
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
          const signup = signupLinkUrl(data);
          if (signup === null) {
            router.replace({ pathname: "/link-entry", params: readInvitation(data) });
            return;
          }
          // Whether or not the browser opens, the camera has nothing more to read.
          Linking.openURL(signup).catch(() => undefined);
          router.back();
        }}
      />
      <Text style={[styles.aim, { paddingTop: insets.top + 24 }]}>Apunte al código QR de su invitación</Text>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 16 }]}>
        <Button title="Cancelar" kind="secondary" glass onPress={() => { router.back(); }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  camera: { flex: 1, backgroundColor: "#000000", justifyContent: "space-between" },
  aim: { color: "#FFFFFF", fontSize: 22, fontWeight: "600", textAlign: "center", paddingHorizontal: 24 },
  bottom: { paddingHorizontal: 24 },
});
