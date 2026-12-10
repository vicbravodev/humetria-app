import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useBiometricName } from "../../hooks/use-biometric-name";
import { BottomSheet } from "../../lib/components/BottomSheet";
import { Button } from "../../lib/components/Button";
import { ICONS } from "../../lib/components/Icon";
import { type PadDrawing, SignaturePad } from "../../lib/components/SignaturePad";
import { biometricKind } from "../../lib/evidence-words";
import { useTheme } from "../../lib/tokens";

interface TraceSheetProps {
  drawing: PadDrawing;
  onChange: (drawing: PadDrawing) => void;
  /** «Ximena Chávez · 7 de diciembre de 2026»: who signs and the day, under the pad. */
  signer: string;
  canSign: boolean;
  onClear: () => void;
  onNoTrace: () => void;
  onSign: () => void;
  /** The sheet lowered: back to the text. */
  onClose: () => void;
}

/** What opens the key, said under «Firmar con mi llave». */
export function useKeyOpens(): string {
  const name = useBiometricName();
  if (Platform.OS === "android") return "Se abre con su huella o su PIN.";
  return biometricKind(name) === "code" ? "Se abre con el código de su teléfono." : `Se abre con ${name}.`;
}

/** Step 2 of 2: a sheet over the paper with the pad on its line, «Borrar», «No puedo trazar» and «Firmar con mi llave». */
export function TraceSheet({ drawing, onChange, signer, canSign, onClear, onNoTrace, onSign, onClose }: TraceSheetProps) {
  const theme = useTheme();
  const opens = useKeyOpens();

  return (
    <BottomSheet scrim onDismiss={onClose}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>Trace su firma</Text>
        <Text style={[styles.step, { color: theme.ink2 }]}>2 de 2</Text>
      </View>
      <View style={[styles.pad, { borderColor: theme.line, backgroundColor: theme.page }]}>
        <SignaturePad drawing={drawing} onChange={onChange} />
        <View pointerEvents="none" style={[styles.line, { backgroundColor: theme.ink3 }]} />
        <Text pointerEvents="none" style={[styles.cross, { color: theme.ink3 }]}>×</Text>
      </View>
      <Text style={[styles.small, { color: theme.ink2 }]}>{signer}</Text>
      <View style={styles.links}>
        <Pressable accessibilityRole="button" onPress={onClear} style={styles.link}>
          <Text style={[styles.linkText, { color: theme.acc }]}>Borrar</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onNoTrace} style={styles.link}>
          <Text style={[styles.linkText, { color: theme.acc }]}>No puedo trazar</Text>
        </Pressable>
      </View>
      <Button title="Firmar con mi llave" icon={ICONS.key} disabled={!canSign} onPress={onSign} />
      <Text style={[styles.small, { color: theme.ink2 }]}>{opens}</Text>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 4 },
  title: Platform.OS === "android" ? { fontSize: 22, lineHeight: 28 } : { fontSize: 22, lineHeight: 28, fontWeight: "700" },
  step: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
  pad: { borderWidth: 1.5, borderStyle: "dashed", borderRadius: 18, overflow: "hidden" },
  line: { position: "absolute", left: 20, right: 20, bottom: 30, height: 1 },
  cross: { position: "absolute", left: 20, bottom: 34, fontSize: 18, lineHeight: 20, fontWeight: "600" },
  links: { flexDirection: "row", justifyContent: "space-between" },
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  small: { fontSize: 13, lineHeight: 18, textAlign: "center" },
});
