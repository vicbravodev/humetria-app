import { Platform, StyleSheet, Text, View } from "react-native";

import { useBiometricName } from "../../hooks/use-biometric-name";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import type { CardCell, Proof } from "../../lib/day-card";
import { biometricKind } from "../../lib/evidence-words";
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

function Cell({ cell, biometric }: { cell: CardCell; biometric: string }) {
  const theme = useTheme();
  const { state } = cell;
  const box = {
    done: { borderColor: "transparent", backgroundColor: theme.fill, borderStyle: "solid" as const, borderWidth: 1.5 },
    next: { borderColor: theme.acc, backgroundColor: theme.soft, borderStyle: "solid" as const, borderWidth: 2 },
    todo: { borderColor: theme.line, backgroundColor: "transparent", borderStyle: "dashed" as const, borderWidth: 1.5 },
    skipped: { borderColor: theme.line, backgroundColor: "transparent", borderStyle: "solid" as const, borderWidth: 1.5 },
    warn: { borderColor: theme.warnLine, backgroundColor: theme.warnBg, borderStyle: "solid" as const, borderWidth: 1.5 },
    queued: { borderColor: theme.ink2, backgroundColor: theme.fill, borderStyle: "dashed" as const, borderWidth: 1.5 },
  }[state];
  const made = state === "done" || state === "warn" || state === "queued";
  const timeColor = state === "warn" ? theme.warn : made ? theme.ink : state === "next" ? theme.acc : theme.ink3;
  const labelColor = state === "warn" ? theme.warn : state === "next" ? theme.onSoft : theme.ink2;
  const shown = cell.time ?? (state === "next" ? "Sigue" : "—");
  return (
    <View accessible accessibilityLabel={cellLabel(cell, biometric)} style={[styles.cell, box]}>
      <Text style={[styles.label, { color: labelColor }]}>{cell.label}</Text>
      <Text style={[figures.cell, styles.time, cell.time === null && styles.word, { color: timeColor }]}>{shown}</Text>
      {cell.proof.length > 0 ? (
        <View style={styles.proof}>
          {cell.proof.map((proof) => (
            <Icon key={proof} name={proofIcon(proof, biometric)} color={state === "warn" ? theme.warn : theme.ink2} size={14} />
          ))}
        </View>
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
  const rows: CardCell[][] = [];
  cells.forEach((cell, index) => {
    if (index % 4 === 0) rows.push([]);
    rows.at(-1)?.push(cell);
  });
  return (
    <View accessibilityLabel="Tarjeta de hoy" style={[styles.card, { backgroundColor: theme.card }, theme.page === "#000000" || Platform.OS === "android" ? null : styles.shadow]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>Marcas de hoy</Text>
        {flagged > 0 ? <Text style={[styles.flagged, { color: theme.warn }]}>{flagged === 1 ? "1 marca señalada" : `${String(flagged)} marcas señaladas`}</Text> : null}
      </View>
      {rows.map((row, index) => (
        <View key={String(index)} style={styles.row}>
          {row.map((cell, at) => (
            <Cell key={`${cell.type}-${String(index * 4 + at)}`} cell={cell} biometric={biometric} />
          ))}
          {/* A short last row keeps the width of a box: the card never stretches a box to fill. */}
          {Array.from({ length: 4 - row.length }, (_, gap) => <View key={`gap-${String(gap)}`} style={styles.gap} />)}
        </View>
      ))}
    </View>
  );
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
  label: { fontSize: 12, lineHeight: 15, fontWeight: "500" },
  time: { lineHeight: 26 },
  word: { fontSize: 17 },
  proof: { flexDirection: "row", gap: 5, minHeight: 14, justifyContent: "center" },
  note: { minHeight: 14, fontSize: 11, lineHeight: 14, fontWeight: "500" },
});
