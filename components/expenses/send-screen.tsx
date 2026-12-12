import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { PendingRow, type RowNote } from "./pending-row";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { Sheet } from "../../lib/components/Sheet";
import { TextField } from "../../lib/components/TextField";
import { overrunBy, toCents } from "../../lib/expense-form";
import { money, overrunLine, rowLine } from "../../lib/expense-words";
import type { Draft, Expenses } from "../../lib/expenses";
import { MIN_TOUCH_TARGET, spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

const REASON_MIN = 5;
const REASON_MAX = 1000;
const MISSING = "Falta comprobante. Sin él no entra en este reembolso.";

interface SendFormProps {
  session: WorkerSession;
  expenses: Expenses & { offline: boolean };
  /** On the stamp: «ALBA DEL BAJÍO · 11 DIC 2026». */
  company: string | null;
  timezone: string;
}

function cents(amount: string): number {
  return toCents(amount) ?? 0;
}

function pesos(total: number): string {
  return `${String(Math.floor(total / 100))}.${String(total % 100).padStart(2, "0")}`;
}

/** By how much an expense passes the policy, as the phone can tell; null when it cannot tell or it does not pass. */
function excessOf(draft: Draft, expenses: Expenses): string | null {
  const proof = draft.receipt === "xml" ? "invoice" : draft.receipt === null ? "none" : "ticket";
  return overrunBy({ amount: draft.amount, categoryId: draft.categoryId, proof }, expenses.caps, expenses.noInvoice);
}

function linesWord(count: number): string {
  return count === 1 ? "1 gasto" : `${String(count)} gastos`;
}

/** One expense of «Por enviar» with its box: off without receipt, with «Agregar comprobante» right there. */
function IncludedRow({ draft, today, checked, disabled, excess, why, error, onToggle, onWhy }: {
  draft: Draft;
  today: string;
  checked: boolean;
  disabled: boolean;
  excess: { flagged: boolean; amount: string | null };
  why: string;
  error: string | null;
  onToggle: () => void;
  onWhy: (text: string) => void;
}) {
  const theme = useTheme();
  const missing = draft.receipt === null;
  const note: RowNote | null = missing ? { text: MISSING, tone: "warn" } : excess.flagged ? { text: excess.amount === null ? "Pasa de su política" : overrunLine(excess.amount), tone: "warn" } : null;
  return (
    <View style={styles.included}>
      <View style={styles.line}>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={draft.category} accessibilityState={{ checked, disabled }} disabled={disabled} hitSlop={8} style={styles.box} onPress={onToggle}>
          <View style={[styles.check, checked ? { backgroundColor: theme.acc, borderColor: theme.acc } : { borderColor: disabled ? theme.line : theme.ink3 }]}>
            {checked ? <Icon name={ICONS.done} color={theme.onAcc} size={16} /> : null}
          </View>
        </Pressable>
        <View style={styles.row}>
          <PendingRow category={draft.category} line={rowLine(draft.spentOn, draft.receipt, today, "short")} amount={draft.amount} receipt={draft.receipt} note={note} />
        </View>
      </View>
      {missing ? (
        <Button kind="plain" small title="Agregar comprobante" accessibilityLabel={`Agregar comprobante a ${draft.category}`} onPress={() => {
          router.push({ pathname: "/expenses/capture", params: { attach: draft.id } });
        }} />
      ) : null}
      {!missing && excess.flagged && checked ? <TextField label="¿Por qué se pasó?" value={why} multiline maxLength={REASON_MAX} onChange={onWhy} /> : null}
      {error === null ? null : <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>}
    </View>
  );
}

/**
 * «Pedir reembolso» (GV2Enviar): what the expenses were for, and the expenses kept in «Por enviar» that go in it. Every one
 * with its receipt goes checked (up to what a reimbursement takes); one without receipt cannot go until it has it; one that
 * passes the policy asks why right there.
 */
export function SendForm({ expenses }: SendFormProps) {
  const theme = useTheme();
  const drafts = expenses.pending.data;
  const ready = drafts.filter((draft) => draft.receipt !== null);
  const [reason, setReason] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(ready.slice(0, expenses.limits.maxLines).map((draft) => draft.id)));
  const [whys, setWhys] = useState<Record<string, string>>(() => Object.fromEntries(drafts.map((draft) => [draft.id, draft.overrunReason ?? ""])));
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);

  const included = drafts.filter((draft) => chosen.has(draft.id));
  const total = included.reduce((sum, draft) => sum + cents(draft.amount), 0);
  const full = chosen.size >= expenses.limits.maxLines;

  function toggle(id: string) {
    setChosen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function send() {
    if (reason.trim().length < REASON_MIN) {
      setReasonError(`Escriba al menos ${String(REASON_MIN)} letras.`);
      return;
    }
    setReasonError(undefined);
  }

  return (
    <Sheet title="Pedir reembolso" onClose={() => {
      router.back();
    }}>
      <View style={styles.group}>
        <TextField label="¿Para qué fueron estos gastos?" value={reason} multiline maxLength={REASON_MAX} error={reasonError} onChange={(text) => {
          setReason(text);
          setReasonError(undefined);
        }} />
        <Text style={[styles.help, { color: theme.ink2 }]}>Su jefe lo lee primero.</Text>
      </View>
      <View style={styles.group}>
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.ink2 }]}>Gastos que incluye</Text>
        {ready.length > expenses.limits.maxLines ? <Text style={[styles.help, { color: theme.ink2 }]}>{`Un reembolso lleva hasta ${linesWord(expenses.limits.maxLines)}.`}</Text> : null}
        <View style={[styles.card, { backgroundColor: theme.fill }]}>
          {drafts.map((draft) => {
            const checked = chosen.has(draft.id);
            const excess = excessOf(draft, expenses);
            return (
              <IncludedRow
                key={draft.id}
                draft={draft}
                today={expenses.today}
                checked={checked}
                disabled={draft.receipt === null || (!checked && full)}
                excess={{ flagged: draft.exceedsPolicy || excess !== null, amount: excess }}
                why={whys[draft.id] ?? ""}
                error={null}
                onToggle={() => {
                  toggle(draft.id);
                }}
                onWhy={(text) => {
                  setWhys((current) => ({ ...current, [draft.id]: text }));
                }}
              />
            );
          })}
        </View>
      </View>
      <Button title={`Pedir reembolso de ${money(pesos(total))}`} disabled={included.length === 0} onPress={send} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  heading: { fontSize: 13, fontWeight: "500", marginHorizontal: spacing.md },
  help: { fontSize: 13, lineHeight: 18, marginHorizontal: spacing.md },
  error: { fontSize: 14, lineHeight: 19, marginHorizontal: spacing.md },
  card: { borderRadius: 16, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  included: { gap: spacing.xs, paddingBottom: spacing.xs },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  box: { width: MIN_TOUCH_TARGET - 16, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  row: { flex: 1, minWidth: 0 },
});
