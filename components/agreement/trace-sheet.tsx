import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../lib/components/Button";
import { type PadDrawing, SignaturePad } from "../../lib/components/SignaturePad";
import { fonts, useTheme } from "../../lib/tokens";

interface TraceSheetProps {
  drawing: PadDrawing;
  onChange: (drawing: PadDrawing) => void;
  /** «Ximena Chávez · 7 de diciembre de 2026»: who signs and the day, under the pad. */
  signer: string;
  canSign: boolean;
  onClear: () => void;
  onNoTrace: () => void;
  onSign: () => void;
}

/** Step 2 of 2: a sheet over the text with the pad, «Borrar», «No puedo trazar» and «Firmar con mi llave». */
export function TraceSheet({ drawing, onChange, signer, canSign, onClear, onNoTrace, onSign }: TraceSheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, styles.scrim]} />
      <View style={[styles.sheet, { backgroundColor: theme.card, marginBottom: Math.max(insets.bottom - 26, 8) }]}>
        <View style={[styles.grabber, { backgroundColor: theme.separator }]} />
        <View style={styles.head}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>Trace su firma</Text>
          <Text style={[styles.step, { color: theme.mutedForeground }]}>2 de 2</Text>
        </View>
        <View style={[styles.pad, { borderColor: theme.border, backgroundColor: theme.background }]}>
          <SignaturePad drawing={drawing} onChange={onChange} />
          <View pointerEvents="none" style={[styles.line, { borderTopColor: theme.mutedForeground }]} />
        </View>
        <View style={styles.links}>
          <Pressable accessibilityRole="button" onPress={onClear} style={styles.link}>
            <Text style={[styles.linkText, { color: theme.primary }]}>Borrar</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onNoTrace} style={styles.link}>
            <Text style={[styles.linkText, { color: theme.primary }]}>No puedo trazar</Text>
          </Pressable>
        </View>
        <Button title="Firmar con mi llave" disabled={!canSign} onPress={onSign} />
        <Text style={[styles.signer, { color: theme.mutedForeground }]}>{signer}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: "rgba(15,23,22,0.35)" },
  sheet: { position: "absolute", left: 8, right: 8, bottom: 8, borderRadius: 40, paddingTop: 10, paddingHorizontal: 20, paddingBottom: 24, gap: 10 },
  grabber: { alignSelf: "center", width: 36, height: 5, borderRadius: 3 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 6 },
  title: { fontSize: 22, fontFamily: fonts.semibold },
  step: { fontSize: 14, fontFamily: fonts.regular },
  pad: { borderWidth: 1.5, borderStyle: "dashed", borderRadius: 18, overflow: "hidden" },
  line: { position: "absolute", left: 18, right: 18, bottom: 16, borderTopWidth: 1, opacity: 0.5 },
  links: { flexDirection: "row", justifyContent: "space-between" },
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { fontSize: 15, fontFamily: fonts.semibold },
  signer: { fontSize: 13, textAlign: "center", fontFamily: fonts.regular },
});
