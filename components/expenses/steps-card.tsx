import { useState } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent, type ViewStyle } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, withSpring } from "react-native-reanimated";

import { Note } from "../../lib/components/Note";
import type { StepBox, Steps } from "../../lib/expense-steps";
import { SPRING } from "../../lib/motion";
import { fonts, useTheme } from "../../lib/tokens";

const GAP = 8;
const RADIUS = 14;

/** What a box says to VoiceOver and TalkBack: its value once done, where it is now, or that it is still to come. */
function spoken(box: StepBox): string {
  if (box.state === "next") return `${box.label}: lo tiene ahora`;
  if (box.state === "todo") return `${box.label}: falta`;
  return box.value === "✓" ? `${box.label}: listo` : `${box.label}: ${box.value}, listo`;
}

function Box({ box }: { box: StepBox }) {
  const theme = useTheme();
  const look: ViewStyle = box.state === "next"
    ? { backgroundColor: theme.soft, borderColor: theme.soft, borderStyle: "solid" }
    : box.state === "todo"
      ? { borderColor: theme.line, borderStyle: "dashed" }
      : { backgroundColor: theme.fill, borderColor: theme.fill, borderStyle: "solid" };
  return (
    <View accessible accessibilityLabel={spoken(box)} style={[styles.box, look]}>
      <Text style={[styles.label, { color: theme.ink2 }]}>{box.label}</Text>
      <Text numberOfLines={1} style={[styles.value, { color: box.state === "todo" ? theme.ink3 : theme.ink }]}>{box.value}</Text>
    </View>
  );
}

/**
 * Where a reimbursement goes (GV2Detalle): Su jefe · Contabilidad · Pagado, the one that has it now in a frame that moves to
 * the next box with the spatial spring (still with «reduce motion»). Rejected and cancelled say so, with the reasons.
 */
export function StepsCard({ steps }: { steps: Steps }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const next = steps.kind === "steps" ? steps.next : null;
  const box = (width - GAP * 2) / 3;
  const frame = useAnimatedStyle(() => ({
    transform: [{ translateX: withSpring((next ?? 0) * (box + GAP), { ...SPRING.spatial, reduceMotion: ReduceMotion.System }) }],
  }));

  if (steps.kind === "note") {
    return (
      <Note kind="warn">
        <View style={styles.note}>
          <Text style={[styles.noteText, { color: theme.warn }]}>{steps.text}</Text>
          {steps.reasons.map((reason) => (
            <Text key={reason} style={[styles.noteText, { color: theme.warn }]}>{reason}</Text>
          ))}
        </View>
      </Note>
    );
  }
  return (
    <View style={styles.row} onLayout={(event: LayoutChangeEvent) => {
      setWidth(event.nativeEvent.layout.width);
    }}>
      {steps.boxes.map((step) => <Box key={step.label} box={step} />)}
      {next === null ? null : (
        <Animated.View testID="steps-frame" pointerEvents="none" style={[styles.frame, { width: box, borderColor: theme.acc }, frame]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: GAP },
  box: { flex: 1, minHeight: 58, borderRadius: RADIUS, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  label: { fontSize: 12, lineHeight: 16 },
  value: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22 },
  frame: { position: "absolute", top: 0, bottom: 0, left: 0, borderRadius: RADIUS, borderWidth: 2 },
  note: { gap: 4 },
  noteText: { fontSize: 15, lineHeight: 20 },
});
