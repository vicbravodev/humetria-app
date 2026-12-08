import { CameraView, useCameraPermissions } from "expo-camera";
import { type ReactNode, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../lib/components/Button";
import { CameraAsk } from "../camera/camera-ask";
import { Glass } from "../../lib/components/Glass";
import { Icon, ICONS } from "../../lib/components/Icon";
import { fonts, MIN_TOUCH_TARGET, spacing, useTheme } from "../../lib/tokens";

interface ScanStepProps {
  markName: string;
  center: string | null;
  problem: string | null;
  onScanned: (value: string) => void;
  onRetry: () => void;
  onCancel: () => void;
}

const SCAN_TINT = "#3CCFBD";

function Corners() {
  return (
    <View pointerEvents="none" style={styles.frame}>
      <View style={[styles.corner, styles.topLeft]} />
      <View style={[styles.corner, styles.topRight]} />
      <View style={[styles.corner, styles.bottomLeft]} />
      <View style={[styles.corner, styles.bottomRight]} />
    </View>
  );
}

function Message({ text, children }: { text: string; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { backgroundColor: Platform.OS === "android" ? theme.surface : theme.background, paddingTop: insets.top + spacing.lg }]}>
      <Text style={[styles.problem, { color: theme.foreground }]}>{text}</Text>
      {children}
    </View>
  );
}

function Torch({ on, onToggle, plain }: { on: boolean; onToggle: () => void; plain: boolean }) {
  const icon = <Icon name={ICONS.flashlight} color={on ? SCAN_TINT : "#FFFFFF"} size={plain ? 24 : 20} />;
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel="Linterna" accessibilityState={{ checked: on }} onPress={onToggle} style={plain ? styles.plainRound : null}>
      {plain ? icon : <Glass dark style={styles.round}>{icon}</Glass>}
    </Pressable>
  );
}

/** Glass on iPhone; on Android a solid dark card, as Material's. */
function CardShell({ children }: { children: ReactNode }) {
  if (Platform.OS === "android") return <View style={[styles.card, styles.cardAndroid]}>{children}</View>;
  return <Glass dark style={styles.card}>{children}</Glass>;
}

/** The camera, only while the person reads the code of their center's screen: one reading, then it closes. */
export function ScanStep({ markName, center, problem, onScanned, onRetry, onCancel }: ScanStepProps) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  // The camera reports the same code many times a second: the first reading is the one.
  const read = useRef(false);

  if (problem !== null) {
    return (
      <Message text={problem}>
        <Button title="Leer de nuevo" onPress={() => {
          read.current = false;
          onRetry();
        }} />
        <Button title="Cancelar" kind="plain" onPress={onCancel} />
      </Message>
    );
  }

  if (permission?.granted !== true) {
    return (
      <CameraAsk
        reason="Para marcar, la app lee el código QR de la pantalla de su centro. Solo usa la cámara mientras lo lee."
        canAsk={permission?.canAskAgain !== false}
        onAllow={() => void requestPermission()}
        onCancel={onCancel}
      />
    );
  }

  return (
    <View style={styles.camera}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={({ data }) => {
          if (read.current) return;
          read.current = true;
          onScanned(data);
        }}
      />
      {Platform.OS === "android" ? (
        <View style={[styles.top, styles.topAndroid, { paddingTop: insets.top + 8 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onCancel} style={styles.plainRound}>
            <Icon name={ICONS.close} color="#F1FAF8" size={24} />
          </Pressable>
          <Text style={styles.titleAndroid}>{markName}</Text>
          <Torch on={torch} onToggle={() => { setTorch((on) => !on); }} plain />
        </View>
      ) : (
        <View style={[styles.top, { paddingTop: insets.top + 18 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onCancel}>
            <Glass dark style={styles.round}><Icon name={ICONS.close} color="#FFFFFF" /></Glass>
          </Pressable>
          <Glass dark style={styles.pill}><Text style={styles.markName}>{markName}</Text></Glass>
          <Torch on={torch} onToggle={() => { setTorch((on) => !on); }} plain={false} />
        </View>
      )}
      <View pointerEvents="none" style={styles.middle}>
        <Corners />
        <Text style={styles.aim}>Apunte al código QR de su centro</Text>
      </View>
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
        <CardShell>
          <Icon name={ICONS.pin} color={SCAN_TINT} size={24} />
          <View style={styles.cardText}>
            {center !== null ? <Text style={styles.where}>Está en {center}</Text> : null}
            <Text style={styles.hint}>Su ubicación se toma solo al marcar</Text>
          </View>
        </CardShell>
      </View>
    </View>
  );
}

const CORNER = { position: "absolute", width: 44, height: 44, borderColor: SCAN_TINT } as const;

const styles = StyleSheet.create({
  page: { flex: 1, padding: spacing.lg, gap: spacing.md },
  problem: { fontSize: 17, lineHeight: 24, fontFamily: fonts.regular },
  camera: { flex: 1, backgroundColor: "#0B0F0E", justifyContent: "space-between" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20 },
  round: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: 999, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  topAndroid: { justifyContent: "flex-start", gap: 4, paddingHorizontal: 8 },
  plainRound: { width: 48, height: 48, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  titleAndroid: { flex: 1, color: "#F1FAF8", fontSize: 20, fontFamily: fonts.medium },
  cardAndroid: { borderRadius: 16, backgroundColor: "#22302C" },
  pill: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999, overflow: "hidden" },
  markName: { color: "#FFFFFF", fontSize: 15, fontFamily: fonts.semibold },
  // Centered on the whole screen, a little above the middle as the camera's own, whatever the bars above and below.
  middle: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", gap: 30, paddingBottom: 60 },
  frame: { width: 240, height: 240 },
  corner: CORNER,
  topLeft: { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 22 },
  topRight: { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 22 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 22 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 22 },
  aim: { color: "#FFFFFF", fontSize: 19, fontFamily: fonts.semibold, textAlign: "center", paddingHorizontal: 30 },
  bottom: { paddingHorizontal: 16 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 30, paddingVertical: 16, paddingHorizontal: 18, overflow: "hidden" },
  cardText: { flex: 1, gap: 2 },
  where: { color: "#FFFFFF", fontSize: 16, fontFamily: fonts.semibold },
  hint: { color: "#C9D6D3", fontSize: 14, fontFamily: fonts.regular },
});
