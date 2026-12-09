import { CameraView, useCameraPermissions } from "expo-camera";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../lib/components/Button";
import { CameraAsk } from "../camera/camera-ask";
import { Icon, ICONS } from "../../lib/components/Icon";
import { MIN_TOUCH_TARGET, spacing, useTheme } from "../../lib/tokens";

interface ScanStepProps {
  markName: string;
  center: string | null;
  problem: string | null;
  onScanned: (value: string) => void;
  onRetry: () => void;
  onCancel: () => void;
}

/** The viewfinder, as the canvas draws it: 250 pt with 32 of radius, in the company's color, the rest of the picture dimmed. */
const FRAME = 250;
const FRAME_TOP = 190;
const FRAME_RADIUS = 32;

function Viewfinder() {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const left = (width - FRAME) / 2;
  const r = FRAME_RADIUS;
  const hole = `M${String(left + r)},${String(FRAME_TOP)} h${String(FRAME - 2 * r)} a${String(r)},${String(r)} 0 0 1 ${String(r)},${String(r)} v${String(FRAME - 2 * r)} a${String(r)},${String(r)} 0 0 1 -${String(r)},${String(r)} h-${String(FRAME - 2 * r)} a${String(r)},${String(r)} 0 0 1 -${String(r)},-${String(r)} v-${String(FRAME - 2 * r)} a${String(r)},${String(r)} 0 0 1 ${String(r)},-${String(r)} z`;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Path d={`M0,0 H${String(width)} V${String(height)} H0 Z ${hole}`} fill="rgba(0,0,0,0.35)" fillRule="evenodd" />
        <Path d={hole} fill="none" stroke={theme.dark ? "#FFFFFF" : theme.band} strokeWidth={4} />
      </Svg>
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

function Torch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel="Linterna" accessibilityState={{ checked: on }} onPress={onToggle} style={[styles.round, on ? styles.torchOn : null]}>
      <Icon name={ICONS.flashlight} color={on ? "#1B2220" : "#FFFFFF"} size={20} />
    </Pressable>
  );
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
      <Viewfinder />
      {/* Over the picture the clock and the battery go light, whatever the phone's appearance: declared, so a re-render of the
          root's «auto» bar cannot turn them dark again, and over a veil so they read on a light picture too. */}
      <StatusBar style="light" />
      <View testID="scan-top-veil" pointerEvents="none" style={[styles.veil, { height: insets.top + 96 }]} />
      <View style={[styles.top, { paddingTop: insets.top + (Platform.OS === "android" ? 8 : 18) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onCancel} style={styles.round}>
          <Icon name={ICONS.close} color="#FFFFFF" size={20} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>{`Marcar ${markName}`}</Text>
        <Torch on={torch} onToggle={() => { setTorch((on) => !on); }} />
      </View>
      <View pointerEvents="none" style={[styles.guide, { top: FRAME_TOP + FRAME + 28 }]}>
        <View style={styles.chip}>
          <Text style={styles.aim}>Apunte al código QR de la pantalla del centro</Text>
        </View>
        <Text style={styles.hint}>{center === null ? "Su ubicación se toma solo al marcar" : `${center} · su ubicación se toma solo al marcar`}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: spacing.lg, gap: spacing.md },
  problem: { fontSize: 17, lineHeight: 24, fontWeight: "400" },
  camera: { flex: 1, backgroundColor: "#1B2220" },
  veil: { position: "absolute", left: 0, right: 0, top: 0, backgroundColor: "rgba(0,0,0,0.45)" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20 },
  torchOn: { backgroundColor: "#FFFFFF" },
  round: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.18)" },
  title: { color: "#FFFFFF", fontSize: 17, lineHeight: 22, fontWeight: "600" },
  guide: { position: "absolute", left: 24, right: 24, alignItems: "stretch", gap: 12 },
  chip: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.62)" },
  aim: { color: "#FFFFFF", fontSize: 16, lineHeight: 21, fontWeight: "500", textAlign: "center" },
  hint: { color: "#FFFFFF", fontSize: 14, lineHeight: 19, textAlign: "center", textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 4 },
});
