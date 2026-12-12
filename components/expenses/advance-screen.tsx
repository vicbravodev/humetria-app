import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { StepsCard } from "./steps-card";
import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { Dialog } from "../../lib/components/Dialog";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { Note } from "../../lib/components/Note";
import { Screen } from "../../lib/components/Screen";
import { errorMessage } from "../../lib/error-messages";
import { advanceSteps } from "../../lib/expense-steps";
import { advanceAskedLine, advanceHolderLine, money } from "../../lib/expense-words";
import { cancelExpense, type ExpenseDetail } from "../../lib/expenses";
import { fonts, radius, spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

/** It can be cancelled only while no one handed the money. */
const CANCELLABLE = ["awaiting_manager", "awaiting_accounting"];

interface AdvanceScreenProps {
  session: WorkerSession;
  detail: ExpenseDetail;
  /** Read it again: after a cancel, what the server says now. */
  onChanged: () => Promise<unknown>;
}

/**
 * An advance asked and waiting (GV2Anticipo «En espera»): the card with how much, what for and which days, the steps Su jefe ·
 * Contabilidad · Entregado and who has it; what it estimated by concept; and «Cancelar este anticipo» while no one handed it.
 */
export function AdvanceScreen({ session, detail, onChanged }: AdvanceScreenProps) {
  const theme = useTheme();
  const setSession = useSession((state) => state.setSession);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { request, lines } = detail;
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
});
