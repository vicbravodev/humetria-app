import { selectionAsync } from "expo-haptics";
import { useMemo, useRef, useState } from "react";
import { type LayoutChangeEvent, PanResponder, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import type { PadPoint } from "../../lib/stroke";
import { useTheme } from "../../lib/tokens";

export interface PadDrawing {
  lines: PadPoint[][];
  width: number;
  height: number;
}

interface SignaturePadProps {
  drawing: PadDrawing;
  onChange: (drawing: PadDrawing) => void;
}

function pathOf(points: readonly PadPoint[]): string {
  return points.map(({ x, y }, index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
}

/** The pad where the person traces: a light tap of the phone when the first line starts. The stroke lives only in the acta. */
export function SignaturePad({ drawing, onChange }: SignaturePadProps) {
  const theme = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const current = useRef(drawing);
  current.current = drawing;
  const sized = useRef(size);
  sized.current = size;

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: ({ nativeEvent }) => {
          if (current.current.lines.length === 0) void selectionAsync();
          onChange({ ...sized.current, lines: [...current.current.lines, [{ x: nativeEvent.locationX, y: nativeEvent.locationY }]] });
        },
        onPanResponderMove: ({ nativeEvent }) => {
          const lines = current.current.lines;
          const last = lines.at(-1) ?? [];
          onChange({ ...sized.current, lines: [...lines.slice(0, -1), [...last, { x: nativeEvent.locationX, y: nativeEvent.locationY }]] });
        },
      }),
    [onChange],
  );

  function measure({ nativeEvent }: LayoutChangeEvent) {
    setSize({ width: nativeEvent.layout.width, height: nativeEvent.layout.height });
  }

  return (
    <View
      accessible
      accessibilityLabel="Espacio para trazar su firma"
      onLayout={measure}
      style={[styles.pad, { borderColor: theme.border, backgroundColor: theme.background }]}
      {...responder.panHandlers}
    >
      <Svg width="100%" height="100%">
        {drawing.lines.map((points, index) => (
          <Path key={index} d={pathOf(points)} stroke={theme.foreground} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  // The server's box is 1000 × 400: the pad keeps its shape.
  pad: { aspectRatio: 2.5, borderWidth: 1, borderStyle: "dashed", borderRadius: 18, overflow: "hidden" },
});
