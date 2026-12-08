import { StyleSheet, Text, View } from "react-native";

import { useBiometricName } from "../../hooks/use-biometric-name";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import { evidenceChips, type EvidenceChip } from "../../lib/evidence-words";
import type { TimelineRow } from "../../lib/timeline";
import { Enter } from "../../lib/components/Motion";
import { fonts, useTheme } from "../../lib/tokens";

const CHIP_ICONS: Record<EvidenceChip["kind"], IconName> = { qr: ICONS.qr, key: ICONS.faceid, zone: ICONS.pin };

function Dot({ row }: { row: TimelineRow }) {
  const theme = useTheme();
  if (row.offline) return <View style={[styles.dot, styles.ring, styles.dashed, { borderColor: theme.warningForeground }]} />;
  if (row.state === "done") return <View style={[styles.dot, { backgroundColor: theme.primary }]} />;
  if (row.state === "next") return <View style={[styles.dot, styles.ring, { borderColor: theme.primary }]} />;
  return <View style={[styles.small, { backgroundColor: theme.border }]} />;
}

function Proof({ row, biometric }: { row: TimelineRow; biometric: string }) {
  const theme = useTheme();
  if (row.offline) {
    return (
      <View style={styles.chip}>
        <Icon name={ICONS.offline} color={theme.warningForeground} size={13} />
        <Text style={[styles.chipText, { color: theme.warningForeground }]}>por enviar</Text>
      </View>
    );
  }
  return (
    <View style={styles.chips}>
      {evidenceChips(row.evidence, biometric).map((chip) => (
        <View key={chip.kind} style={styles.chip}>
          <Icon name={CHIP_ICONS[chip.kind]} color={theme.mutedForeground} size={13} />
          <Text style={[styles.chipText, { color: theme.mutedForeground }]}>{chip.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** «Marcas de hoy»: a filled dot is done (with what proved it), the ring is next, a gray dot is still ahead. */
export function MarkTimeline({ rows }: { rows: readonly TimelineRow[] }) {
  const theme = useTheme();
  const biometric = useBiometricName();
  if (rows.length === 0) return null;

  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.mutedForeground }]}>Marcas de hoy</Text>
      {rows.map((row, index) => {
        const later = row.state === "later";
        const proof = row.state === "done" ? <Proof row={row} biometric={biometric} /> : null;
        return (
          <Enter key={`${row.type}-${String(index)}`} index={index} style={styles.row}>
            <View style={styles.rail}>
              {/* The line stops short of each dot: it joins them, it never runs through a ring. */}
              <View style={[styles.line, { backgroundColor: index > 0 ? theme.separator : "transparent" }]} />
              <Dot row={row} />
              <View style={[styles.line, { backgroundColor: index < rows.length - 1 ? theme.separator : "transparent" }]} />
            </View>
            <Text style={[styles.time, { color: later ? theme.mutedForeground : theme.foreground, fontFamily: row.state === "done" ? fonts.semibold : fonts.regular }]}>{row.time ?? ""}</Text>
            <Text style={[styles.label, { color: later ? theme.mutedForeground : theme.foreground, fontFamily: row.state === "next" ? fonts.semibold : fonts.regular }]}>{row.label}</Text>
            {proof}
          </Enter>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 0 },
  title: { fontSize: 14, fontFamily: fonts.medium, marginBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 46, gap: 12 },
  rail: { width: 14, alignSelf: "stretch", alignItems: "center", gap: 4 },
  line: { flex: 1, width: 2 },
  dot: { width: 13, height: 13, borderRadius: 999 },
  ring: { borderWidth: 2.5, backgroundColor: "transparent" },
  dashed: { borderStyle: "dashed" },
  small: { width: 7, height: 7, borderRadius: 999 },
  time: { width: 50, fontSize: 17, fontVariant: ["tabular-nums"] },
  label: { flex: 1, fontSize: 17 },
  chips: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 10, flexShrink: 1 },
  chip: { flexDirection: "row", alignItems: "center", gap: 3 },
  chipText: { fontSize: 13, fontFamily: fonts.regular },
});
