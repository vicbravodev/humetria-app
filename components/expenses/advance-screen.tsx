import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PendingRow, queuedRow } from "./pending-row";
import { StepsCard } from "./steps-card";
import { useExpenseQueue } from "../../hooks/use-expense-queue";
import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { Dialog } from "../../lib/components/Dialog";
import { ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { Note } from "../../lib/components/Note";
import { Screen } from "../../lib/components/Screen";
import { ThumbButton } from "../../lib/components/ThumbButton";
import { errorMessage } from "../../lib/error-messages";
import { advanceSteps } from "../../lib/expense-steps";
import { advanceAskedLine, advanceHolderLine, lineReceipt, missingProofLine, money, proofDueLine, receiptsWords, rowLine } from "../../lib/expense-words";
import { cancelExpense, type Balance, type ExpenseDetail } from "../../lib/expenses";
import { fonts, radius, spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

/** It can be cancelled only while no one handed the money. */
const CANCELLABLE = ["awaiting_manager", "awaiting_accounting"];
const DOCK_GAP = 16;

interface AdvanceScreenProps {
  session: WorkerSession;
  detail: ExpenseDetail;
  /** Read it again: after a cancel, what the server says now. */
  onChanged: () => Promise<unknown>;
}

function AmountRow({ label, amount }: { label: string; amount: string }) {
  const theme = useTheme();
  return (
    <View style={styles.amountRow}>
      <Text style={[styles.amountLabel, { color: theme.ink2 }]}>{label}</Text>
      <Text style={[styles.amountValue, { color: theme.ink }]}>{money(amount)}</Text>
    </View>
  );
}

/**
 * An advance handed (GV2Anticipo «Entregado»): how much, what is proven and what is left, until when; its expenses, the ones
 * still on the phone first, each without receipt with «Agregar»; and «Agregar gasto», which keeps the new one in it.
 */
function DeliveredAdvance({ detail, balance }: { detail: ExpenseDetail; balance: Balance }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const entries = useExpenseQueue((state) => state.entries);
  const uploading = useExpenseQueue((state) => state.uploading);
  const [dock, setDock] = useState(0);
  const { request } = detail;
  const lines = detail.lines.filter((line) => line.phase === "actual");
  const queued = entries
    .filter((entry) => entry.target.kind === "advance" && entry.target.requestId === request.id)
    .map((entry) => queuedRow(entry, detail.categories, uploading, detail.today));
  const missing = missingProofLine(lines.filter((line) => lineReceipt(line.receipts) === null).map((line) => line.category));
  const adding = detail.canAddProof;
  const capture = (params: Record<string, string>) => {
    router.push({ pathname: "/expenses/capture", params: { advance: request.id, ...params } });
  };

  return (
    <View style={styles.page}>
      <Screen title="Anticipo" onBack={() => {
        router.back();
      }}>
        <View style={[styles.card, { backgroundColor: Platform.OS === "android" ? theme.container : theme.card, borderRadius: radius.card }]}>
          <Text style={[styles.kicker, { color: theme.ink2 }]}>{`Entregado · ${request.reason}`}</Text>
          <Text style={[styles.amount, { color: theme.ink }]}>{money(balance.released)}</Text>
          <View style={[styles.amounts, { borderTopColor: theme.separator }]}>
            <AmountRow label="Comprobado" amount={balance.proven} />
            <AmountRow label="Le quedan por comprobar" amount={balance.left} />
          </View>
          {request.proofDueOn === null ? null : <Text style={[styles.holder, { color: request.overdue ? theme.danger : theme.ink2 }]}>{proofDueLine(request.proofDueOn, detail.today)}</Text>}
        </View>
        <ListGroup title={`Gastos del anticipo · ${String(queued.length + lines.length)}`}>
          <View testID="advance-lines" style={styles.lines}>
            {queued.map((row, index) => (
              <PendingRow key={row.key} first={index === 0} category={row.category} line={row.line} amount={row.amount} receipt={row.receipt} phase={row.phase} />
            ))}
            {lines.map((line, index) => {
              const receipt = lineReceipt(line.receipts);
              return (
                <PendingRow
                  key={line.id}
                  first={queued.length + index === 0}
                  category={line.category}
                  line={line.spentOn === null ? receiptsWords(line.receipts) : rowLine(line.spentOn, receipt, detail.today, "list")}
                  amount={line.amount}
                  receipt={receipt}
                  onAdd={adding ? () => {
                    router.push({ pathname: "/expenses/capture", params: { attach: line.id, request: request.id } });
                  } : null}
                />
              );
            })}
          </View>
        </ListGroup>
        {missing === null ? null : <Text style={[styles.missing, { color: theme.warn }]}>{missing}</Text>}
        {adding ? <View style={{ height: Math.max(72, dock + DOCK_GAP) }} /> : null}
      </Screen>
      {adding ? (
        <View style={[styles.dock, { bottom: insets.bottom + DOCK_GAP }]} onLayout={(event: LayoutChangeEvent) => {
          setDock(event.nativeEvent.layout.height);
        }}>
          <ThumbButton
            label="Agregar gasto"
            moreLabel="Más formas de agregar"
            onPress={() => {
              capture({});
            }}
            menu={[
              { label: "Elegir de Fotos", icon: ICONS.camera, onPress: () => {
                capture({ from: "photos" });
              } },
              { label: "Subir factura XML", icon: ICONS.document, onPress: () => {
                capture({ from: "xml" });
              } },
            ]}
          />
        </View>
      ) : null}
    </View>
  );
}

/**
 * An advance (GV2Anticipo): asked and waiting («En espera»): the card with how much, what for and which days, the steps Su jefe ·
 * Contabilidad · Entregado and who has it; what it estimated by concept; and «Cancelar este anticipo» while no one handed it.
 */
export function AdvanceScreen({ session, detail, onChanged }: AdvanceScreenProps) {
  const theme = useTheme();
  const setSession = useSession((state) => state.setSession);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { request, lines, balance } = detail;
  const holder = advanceHolderLine(request);
  const estimates = lines.filter((line) => line.phase === "estimate");

  async function cancel() {
    setAsking(false);
    setBusy(true);
    setNotice(null);
    try {
      const result = await cancelExpense(session, request.id, setSession);
      if (result.kind === "refused") {
        setNotice(result.reason);
        return;
      }
      await onChanged();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (request.released !== null && balance !== null) return <DeliveredAdvance detail={detail} balance={balance} />;
  return (
    <View style={styles.page}>
      <Screen title="Anticipo" onBack={() => {
        router.back();
      }}>
        <View style={[styles.card, { backgroundColor: Platform.OS === "android" ? theme.container : theme.card, borderRadius: radius.card }]}>
          <Text style={[styles.kicker, { color: theme.ink2 }]}>Anticipo pedido</Text>
          <Text style={[styles.amount, { color: theme.ink }]}>{money(request.amount)}</Text>
          <Text style={[styles.reason, { color: theme.ink }]}>{request.reason}</Text>
          <Text style={[styles.summary, { color: theme.ink2 }]}>{advanceAskedLine(request, detail.today)}</Text>
          <StepsCard steps={advanceSteps(request, lines)} />
          {holder === null ? null : <Text style={[styles.holder, { color: theme.ink2 }]}>{holder}</Text>}
        </View>
        {estimates.length === 0 ? null : (
          <ListGroup title="Lo que pidió">
            {estimates.map((line, index) => (
              <ListRow key={line.id} first={index === 0} title={line.category} subtitle="Estimado" trailing={<Text style={[styles.trailing, { color: theme.ink }]}>{money(line.amount)}</Text>} />
            ))}
          </ListGroup>
        )}
        {notice === null ? null : <Note kind="warn">{notice}</Note>}
        {detail.canCancel && CANCELLABLE.includes(request.status) ? <Button kind="plain" danger title="Cancelar este anticipo" disabled={busy} onPress={() => {
          setAsking(true);
        }} /> : null}
      </Screen>
      {asking ? (
        <Dialog
          title={`¿Cancelar el anticipo de ${money(request.amount)}?`}
          body="Ya no lo revisará nadie. Si lo necesita después, tendrá que pedirlo de nuevo."
          buttons={[
            { label: "No", onPress: () => { setAsking(false); } },
            { label: "Sí, cancelar", primary: true, danger: true, onPress: () => void cancel() },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  card: { padding: spacing.md, gap: 10 },
  kicker: { fontSize: 13, fontWeight: "600" },
  amount: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 46, fontVariant: ["tabular-nums"], marginTop: -6 },
  reason: { fontSize: 17, lineHeight: 22, fontWeight: "600", marginTop: -6 },
  summary: { fontSize: 15, lineHeight: 20, marginTop: -6 },
  holder: { fontSize: 14, lineHeight: 19 },
  trailing: { fontSize: 17, fontVariant: ["tabular-nums"] },
  amounts: { gap: 6, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  amountRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
  amountLabel: { fontSize: 15, lineHeight: 20 },
  amountValue: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, fontVariant: ["tabular-nums"] },
  lines: { paddingHorizontal: spacing.md },
  missing: { fontSize: 14, lineHeight: 19, marginHorizontal: spacing.md },
  dock: { position: "absolute", left: Platform.OS === "android" ? 16 : 20, right: Platform.OS === "android" ? 16 : 20 },
});
