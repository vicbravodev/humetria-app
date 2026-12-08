import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useTurnable } from "../../hooks/use-turnable";
import { Button } from "../../lib/components/Button";
import { type PadDrawing, SignaturePad } from "../../lib/components/SignaturePad";
import { type Stroke, toStroke } from "../../lib/stroke";
import { fonts, spacing, useTheme } from "../../lib/tokens";

type Step = "read" | "trace" | "no_trace";

const EMPTY: PadDrawing = { lines: [], width: 0, height: 0 };

interface ReceiptSignerProps {
  busy: boolean;
  onSign: (stroke: Stroke | null) => void;
}

/** «Firmar que lo recibí»: a traced stroke, or the key of the phone alone when the person cannot trace. */
export function ReceiptSigner({ busy, onSign }: ReceiptSignerProps) {
  const theme = useTheme();
  const [step, setStep] = useState<Step>("read");
  const [drawing, setDrawing] = useState<PadDrawing>(EMPTY);
  const stroke = toStroke(drawing.lines, drawing.width, drawing.height);
  useTurnable(step === "trace");

  if (step === "read") {
    return <Button title="Firmar que lo recibí" onPress={() => {
      setStep("trace");
    }} />;
  }
  if (step === "no_trace") {
    return (
      <View style={styles.panel}>
        <Text style={[styles.body, { color: theme.foreground }]}>Firmará solo con la llave de este teléfono. Su acta dirá que no trazó.</Text>
        <Button title="Firmar con mi llave" disabled={busy} onPress={() => {
          onSign(null);
        }} />
        <Button title="Prefiero trazar" kind="plain" onPress={() => {
          setStep("trace");
        }} />
      </View>
    );
  }
  return (
    <View style={styles.panel}>
      <Text style={[styles.title, { color: theme.foreground }]}>Trace su firma</Text>
      <SignaturePad drawing={drawing} onChange={setDrawing} />
      <View style={styles.row}>
        <View style={styles.half}><Button title="Borrar" kind="plain" onPress={() => {
          setDrawing(EMPTY);
        }} /></View>
        <View style={styles.half}><Button title="Firmar" disabled={stroke === null || busy} onPress={() => {
          onSign(stroke);
        }} /></View>
      </View>
      <Button title="No puedo trazar" kind="plain" onPress={() => {
        setStep("no_trace");
      }} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.sm },
  title: { fontSize: 20, fontFamily: fonts.semibold },
  body: { fontSize: 17, lineHeight: 25, fontFamily: fonts.regular },
  row: { flexDirection: "row", gap: spacing.sm },
  half: { flex: 1 },
});
