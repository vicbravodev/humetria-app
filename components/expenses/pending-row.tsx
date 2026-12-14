import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icon, ICONS } from "../../lib/components/Icon";
import { money, QUEUE_WORDS, receiptBadge, rowLine } from "../../lib/expense-words";
import type { DraftReceipt, Named } from "../../lib/expenses";
import type { QueuedExpense } from "../../lib/expenses-offline/entry";
import { fonts, MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";

/** Where an expense stands: on the server, waiting on the phone for signal, going up, or not taken by the server. */
export type RowPhase = { kind: "saved" } | { kind: "queued" } | { kind: "uploading" } | { kind: "kept"; reason: string | null };

export interface RowNote {
  text: string;
  /** Amber for what went past the policy; red for what was rejected. */
  tone: "warn" | "danger";
}

interface PendingRowProps {
  category: string;
  /** Under the category: «Hoy · Foto del ticket». */
  line: string;
  amount: string;
  receipt: DraftReceipt | null;
  phase?: RowPhase;
  note?: RowNote | null;
  /** «Falta comprobante · Agregar»: only on the server's, without receipt. */
  onAdd?: (() => void) | null;
  /** «Corregir»: its amount, category or day; never while it waits for signal or goes up. */
  onCorrect?: (() => void) | null;
  /** «Quitar»: it goes; never while it waits for signal or goes up. */
  onRemove?: (() => void) | null;
  /** «Cambiar comprobante»: another receipt for one sent that has it. */
  onReplace?: (() => void) | null;
  first?: boolean;
  /** What was asked, struck through under the amount, when accounting accepted less (`amount` is then what it accepted). */
  asked?: string | null;
  /** What accounting decided, under the amount: green accepted, amber accepted in part, red rejected. */
  verdict?: { text: string; tone: "ok" | "warn" | "danger" } | null;
}

/** «Corregir · Cambiar comprobante · Quitar» under an expense, each read with its category. */
function RowActions({ category, onCorrect, onReplace, onRemove }: { category: string; onCorrect: (() => void) | null; onReplace: (() => void) | null; onRemove: (() => void) | null }) {
  const theme = useTheme();
  return (
    <View style={styles.actions}>
      {onReplace === null ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={`Cambiar el comprobante de ${category}`} hitSlop={8} onPress={onReplace}>
          <Text style={[styles.line, styles.strong, { color: theme.acc }]}>Cambiar comprobante</Text>
        </Pressable>
      )}
      {onCorrect === null ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={`Corregir ${category}`} hitSlop={8} onPress={onCorrect}>
          <Text style={[styles.line, styles.strong, { color: theme.acc }]}>Corregir</Text>
        </Pressable>
      )}
      {onRemove === null ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${category}`} hitSlop={8} onPress={onRemove}>
          <Text style={[styles.line, styles.strong, { color: theme.danger }]}>Quitar</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * What proves it, in the 44 pt square at the row's start: a badge Foto, PDF or XML (D16), dashed amber without receipt. The
 * one place that decides it, so a thumbnail of the photo can take its place later.
 */
function ReceiptMark({ receipt }: { receipt: DraftReceipt | null }) {
  const theme = useTheme();
  const badge = receiptBadge(receipt);
  if (badge === null) {
    return (
      <View style={[styles.mark, styles.missing, { borderColor: theme.warnLine }]}>
        <Icon name={ICONS.receipt} color={theme.warnLine} size={20} />
      </View>
    );
  }
  return (
    <View style={[styles.mark, { backgroundColor: theme.soft }]}>
      <Text style={[styles.badge, { color: theme.onSoft }]}>{badge}</Text>
    </View>
  );
}

/**
 * One expense (GV2Lista, GV2Detalle): what proves it, its category, its day and its amount. On the phone it says whether it
 * waits for signal or goes up; one the server did not take says why. «Corregir» and «Quitar» go under it when they are offered.
 */
export function PendingRow({ category, line, amount, receipt, phase = { kind: "saved" }, note = null, onAdd = null, onCorrect = null, onRemove = null, onReplace = null, first = true, asked = null, verdict = null }: PendingRowProps) {
  const theme = useTheme();
  const status = phase.kind === "queued" ? QUEUE_WORDS.queued : phase.kind === "uploading" ? QUEUE_WORDS.uploading : null;
  const addable = phase.kind === "saved" && receipt === null && onAdd !== null;
  const settled = phase.kind === "saved" || phase.kind === "kept";
  return (
    <View style={[styles.row, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}>
      <ReceiptMark receipt={receipt} />
      <View style={styles.words}>
        <Text style={[styles.title, { color: theme.ink }]}>{category}</Text>
        <Text style={[styles.line, { color: theme.ink2 }]}>{line}</Text>
        {status === null ? null : <Text style={[styles.line, { color: theme.ink2 }]}>{status}</Text>}
        {phase.kind === "kept" ? <Text style={[styles.line, styles.strong, { color: theme.danger }]}>{QUEUE_WORDS.kept}</Text> : null}
        {phase.kind === "kept" && phase.reason !== null ? <Text style={[styles.line, { color: theme.danger }]}>{phase.reason}</Text> : null}
        {note === null ? null : <Text style={[styles.line, { color: note.tone === "warn" ? theme.warn : theme.danger }]}>{note.text}</Text>}
        {addable ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Agregar comprobante a ${category}`} hitSlop={8} onPress={onAdd}>
            <Text style={[styles.line, { color: theme.warn }]}>
              {"Falta comprobante · "}
              <Text style={[styles.strong, { color: theme.acc }]}>Agregar</Text>
            </Text>
          </Pressable>
        ) : null}
        {settled && (onCorrect !== null || onRemove !== null || onReplace !== null) ? <RowActions category={category} onCorrect={onCorrect} onReplace={onReplace} onRemove={onRemove} /> : null}
      </View>
      <View style={[styles.end, asked === null && verdict === null ? null : styles.top]}>
        <Text style={[styles.amount, { color: theme.ink }]}>{money(amount)}</Text>
        {asked === null ? null : <Text accessibilityLabel={`Pidió ${money(asked)}`} style={[styles.asked, { color: theme.ink2 }]}>{money(asked)}</Text>}
        {verdict === null ? null : <Text style={[styles.verdict, { color: verdict.tone === "ok" ? theme.ok : verdict.tone === "warn" ? theme.warn : theme.danger }]}>{verdict.text}</Text>}
      </View>
    </View>
  );
}

/** An expense waiting on the phone, as a row: its category by name («Gasto» when it is not known here) and what proves it. */
export function queuedRow(entry: QueuedExpense, categories: readonly Named[], uploading: ReadonlySet<string>, today: string) {
  const { fields, files } = entry;
  const receipt: DraftReceipt | null = files.invoice !== null ? "xml" : (files.receipt?.kind ?? null);
  const category = categories.find((known) => known.id === fields.categoryId)?.name ?? "Gasto";
  const phase: RowPhase = entry.state === "kept" ? { kind: "kept", reason: entry.reason } : uploading.has(entry.id) ? { kind: "uploading" } : { kind: "queued" };
  return { key: entry.id, category, line: rowLine(fields.spentOn, receipt, today, "list"), amount: fields.amount, receipt, phase };
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, minHeight: MIN_TOUCH_TARGET + 12 },
  mark: { width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  missing: { borderWidth: 1.5, borderStyle: "dashed" },
  badge: { fontFamily: fonts.extrabold, fontSize: 11, letterSpacing: 0.4 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 17, lineHeight: 22 },
  line: { fontSize: 14, lineHeight: 19 },
  strong: { fontWeight: "600" },
  actions: { flexDirection: "row", gap: 20, paddingTop: 2 },
  end: { alignItems: "flex-end" },
  top: { alignSelf: "flex-start", paddingTop: 2 },
  asked: { fontSize: 13, lineHeight: 18, textDecorationLine: "line-through", fontVariant: ["tabular-nums"] },
  verdict: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  amount: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, fontVariant: ["tabular-nums"] },
});
