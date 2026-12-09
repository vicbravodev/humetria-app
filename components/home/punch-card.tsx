import { useEffect, useState } from "react";
import { type LayoutRectangle, Platform, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";

import { useBiometricName } from "../../hooks/use-biometric-name";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import type { CardCell, Proof } from "../../lib/day-card";
import { biometricKind } from "../../lib/evidence-words";
import { DURATION, enterCell, SPRINGS } from "../../lib/motion";
import { figures, radius, type, useTheme } from "../../lib/tokens";

const KEY_ICONS = { face: ICONS.faceid, finger: ICONS.fingerprint, code: ICONS.pinCode } as const;

function proofIcon(proof: Proof, biometric: string): IconName {
  if (proof === "key") return KEY_ICONS[biometricKind(biometric)];
  return { qr: ICONS.qr, zone: ICONS.pin, out: ICONS.warn, queued: ICONS.cloud }[proof];
}

const PROOF_WORDS: Record<Exclude<Proof, "key">, string> = { qr: "con el QR", zone: "en zona", out: "fuera de la zona", queued: "por enviar" };

/** What VoiceOver and TalkBack say for one box: «Regreso, 15:01, con Face ID, fuera de la zona». */
export function cellLabel(cell: CardCell, biometric: string): string {
  const time = cell.time ?? { next: "sigue", todo: "por venir", skipped: "sin marca" }[cell.state === "next" || cell.state === "skipped" ? cell.state : "todo"];
  const proof = cell.proof.map((item) => (item === "key" ? `con ${biometric}` : PROOF_WORDS[item]));
  return [cell.label, time, ...(cell.note === null ? [] : [`a las ${cell.note}`]), ...proof].join(", ");
}

interface CellProps {
  cell: CardCell;
  biometric: string;
  onPlaced: (layout: LayoutRectangle) => void;
}

function Cell({ cell, biometric, onPlaced }: CellProps) {
  const theme = useTheme();
  const { state } = cell;
  // «Sigue» draws its ring with the card's travelling frame; a mark kept in the phone, with a dashed edge that fades to
  // solid once it was sent (canvas «Sin señal → enviada»).
  const box = {
    done: { borderColor: "transparent", backgroundColor: theme.fill, borderStyle: "solid" as const, borderWidth: 1.5 },
    next: { borderColor: "transparent", backgroundColor: theme.soft, borderStyle: "solid" as const, borderWidth: 2 },
    todo: { borderColor: theme.line, backgroundColor: "transparent", borderStyle: "dashed" as const, borderWidth: 1.5 },
    skipped: { borderColor: theme.line, backgroundColor: "transparent", borderStyle: "solid" as const, borderWidth: 1.5 },
    warn: { borderColor: theme.warnLine, backgroundColor: theme.warnBg, borderStyle: "solid" as const, borderWidth: 1.5 },
    queued: { borderColor: "transparent", backgroundColor: theme.fill, borderStyle: "solid" as const, borderWidth: 1.5 },
  }[state];
  const made = state === "done" || state === "warn" || state === "queued";
  const timeColor = state === "warn" ? theme.warn : made ? theme.ink : state === "next" ? theme.acc : theme.ink3;
  const labelColor = state === "warn" ? theme.warn : state === "next" ? theme.onSoft : theme.ink2;
  const shown = cell.time ?? (state === "next" ? "Sigue" : "—");
  return (
    <View
      accessible
      accessibilityLabel={cellLabel(cell, biometric)}
      onLayout={(event) => {
        onPlaced(event.nativeEvent.layout);
      }}
      style={[styles.cell, box]}
    >
      {state === "queued" ? <Animated.View exiting={FadeOut.duration(DURATION.change)} pointerEvents="none" style={[styles.edge, { borderColor: theme.ink2 }]} /> : null}
      <Text style={[styles.label, { color: labelColor }]}>{cell.label}</Text>
      <Animated.View key={shown} entering={enterCell()}>
        <Text testID="card-time" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.6} style={[figures.cell, styles.time, cell.time === null && styles.word, { color: timeColor }]}>{shown}</Text>
      </Animated.View>
      {cell.proof.length > 0 ? (
        <Animated.View key={cell.proof.join()} entering={FadeIn.duration(DURATION.change)} style={styles.proof}>
          {cell.proof.map((proof) => (
            <Icon key={proof} name={proofIcon(proof, biometric)} color={state === "warn" ? theme.warn : theme.ink2} size={14} />
          ))}
        </Animated.View>
      ) : (
        <Text style={[styles.note, { color: labelColor }]}>{cell.note ?? ""}</Text>
      )}
    </View>
  );
}

interface PunchCardProps {
  cells: readonly CardCell[];
  /** Beside the title, in amber: «1 marca señalada». */
  flagged: number;
}

/** «Marcas de hoy»: the day in boxes of four, as the paper card of the time clock. */
export function PunchCard({ cells, flagged }: PunchCardProps) {
  const theme = useTheme();
  const biometric = useBiometricName();
  const [rowTops, setRowTops] = useState<Record<number, { x: number; y: number }>>({});
  const [boxes, setBoxes] = useState<Record<number, LayoutRectangle>>({});
  const next = cells.findIndex((cell) => cell.state === "next");
  const box = boxes[next];
  const top = rowTops[Math.floor(next / 4)];
  // A box is placed in its row and the row in the card: the ring sits on the box only with both.
  const target = box === undefined || top === undefined ? null : { x: top.x + box.x, y: top.y + box.y, width: box.width, height: box.height };
  const rows: CardCell[][] = [];
  cells.forEach((cell, index) => {
    if (index % 4 === 0) rows.push([]);
    rows.at(-1)?.push(cell);
  });
  return (
    <View accessibilityLabel="Tarjeta de hoy" style={[styles.card, { backgroundColor: theme.card }, theme.dark || Platform.OS === "android" ? null : styles.shadow]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>Marcas de hoy</Text>
        {flagged > 0 ? <Text style={[styles.flagged, { color: theme.warn }]}>{flagged === 1 ? "1 marca señalada" : `${String(flagged)} marcas señaladas`}</Text> : null}
      </View>
      {/* What the card shows when it opens is simply there; only what changes afterwards moves. */}
      <LayoutAnimationConfig skipEntering>
      {rows.map((row, index) => (
        <View
          key={String(index)}
          onLayout={(event) => {
            const { x, y } = event.nativeEvent.layout;
            setRowTops((tops) => {
              const known = tops[index];
              return known !== undefined && known.x === x && known.y === y ? tops : { ...tops, [index]: { x, y } };
            });
          }}
          style={styles.row}
        >
          {row.map((cell, at) => {
            const position = index * 4 + at;
            return (
              <Cell
                key={`${cell.type}-${String(position)}`}
                cell={cell}
                biometric={biometric}
                onPlaced={(layout) => {
                  setBoxes((placed) => (sameBox(placed[position], layout) ? placed : { ...placed, [position]: layout }));
                }}
              />
            );
          })}
          {/* A short last row keeps the width of a box: the card never stretches a box to fill. */}
          {Array.from({ length: 4 - row.length }, (_, gap) => <View key={`gap-${String(gap)}`} style={styles.gap} />)}
        </View>
      ))}
      </LayoutAnimationConfig>
      {target === null ? null : <NextFrame target={target} color={theme.acc} />}
    </View>
  );
}

function sameBox(a: LayoutRectangle | undefined, b: LayoutRectangle): boolean {
  return a !== undefined && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/**
 * The ring of «Sigue»: when a mark stays it jumps to the next box with a soft spring (iPhone smooth; Android Expressive's
 * fast spatial 800 / 0.6). The first time, and with «reduce motion», it is simply there.
 */
function NextFrame({ target, color }: { target: LayoutRectangle; color: string }) {
  const reduced = useReducedMotion();
  const x = useSharedValue(target.x);
  const y = useSharedValue(target.y);
  const spring = Platform.OS === "android" ? SPRINGS.android.fast : SPRINGS.ios.spatial;
  useEffect(() => {
    x.value = reduced ? target.x : withSpring(target.x, spring);
    y.value = reduced ? target.y : withSpring(target.y, spring);
  }, [reduced, spring, target.x, target.y, x, y]);
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  return <Animated.View pointerEvents="none" style={[styles.frame, { width: target.width, height: target.height, borderColor: color }, moved]} />;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, paddingTop: 14, paddingHorizontal: 12, paddingBottom: 12, gap: 6 },
  shadow: { boxShadow: "0 1px 0 rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.06)" },
  head: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: 2, paddingBottom: 4 },
  title: { ...type.label, fontWeight: "600" },
  flagged: { ...type.footnote, fontWeight: "500" },
  row: { flexDirection: "row", gap: 6 },
  cell: { flex: 1, minWidth: 0, borderRadius: radius.cell, paddingTop: 9, paddingHorizontal: 4, paddingBottom: 8, alignItems: "center", gap: 5 },
  gap: { flex: 1 },
  edge: { position: "absolute", top: -1.5, left: -1.5, right: -1.5, bottom: -1.5, borderRadius: radius.cell, borderWidth: 1.5, borderStyle: "dashed" },
  frame: { position: "absolute", left: 0, top: 0, borderRadius: radius.cell, borderWidth: 2 },
  label: { fontSize: 12, lineHeight: 15, fontWeight: "500" },
  time: { lineHeight: 26 },
  word: { fontSize: 17 },
  proof: { flexDirection: "row", gap: 5, minHeight: 14, justifyContent: "center" },
  note: { minHeight: 14, fontSize: 11, lineHeight: 14, fontWeight: "500" },
});
