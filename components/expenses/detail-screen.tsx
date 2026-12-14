import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { AdvanceScreen } from "./advance-screen";
import { PendingRow, type RowNote } from "./pending-row";
import { RemoveDialog, REMOVE_WORDS } from "./remove-dialog";
import { StepsCard } from "./steps-card";
import { useExpenseRequest } from "../../hooks/use-expenses";
import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { Button } from "../../lib/components/Button";
import { Dialog } from "../../lib/components/Dialog";
import { ListGroup } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { Screen } from "../../lib/components/Screen";
import { errorMessage } from "../../lib/error-messages";
import { removeLine } from "../../lib/expense-advances";
import { reimbursementSteps } from "../../lib/expense-steps";
import { acceptedNote, holderLine, lineVerdict, toPay, lineReceipt, money, receiptsWords, rowLine, sentSummary } from "../../lib/expense-words";
import { toCents } from "../../lib/expense-form";
import { cancelExpense, lineActions, type ExpenseDetail, type ExpenseLine } from "../../lib/expenses";
import { fonts, radius, spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

/**
 * What a line of a reimbursement says under it: why it was rejected (red); or, in amber, how much accounting accepted when it
 * was less than asked, then why it passed the policy.
 */
function lineNote(line: ExpenseLine): RowNote | null {
  if (line.status === "rejected") return { text: line.rejectionReason ?? "Se rechazó este comprobante.", tone: "danger" };
  const said = [
    acceptedNote(line.amount, line.accepted),
    line.exceedsPolicy && line.overrunReason !== null ? `Pasa de su política: ${line.overrunReason}` : null,
  ].filter((text) => text !== null);
  return said.length === 0 ? null : { text: said.join("\n"), tone: "warn" };
}

/** The amount a line shows: what accounting accepted, once it decided less than asked; otherwise what was asked. */
function lineAmount(line: ExpenseLine): string {
  return acceptedNote(line.amount, line.accepted) === null || line.accepted === null ? line.amount : line.accepted;
}

/**
 * A reimbursement sent (GV2Detalle): its reason as the title; a card with the amount, its days, the steps and who has it; each
 * expense drawn as in «Por enviar»; and «Cancelar este reembolso», which says how much and that the expenses do not go back.
 * While accounting reviews it, a rejected expense takes another receipt or goes (`lineActions`); the server says when it is the
 * last one.
 */
function ReimbursementDetail({ session, detail, onChanged }: { session: WorkerSession; detail: ExpenseDetail; onChanged: () => Promise<unknown> }) {
  const theme = useTheme();
  const setSession = useSession((state) => state.setSession);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ExpenseLine | null>(null);
  const { request, lines } = detail;
  const holder = holderLine(request);
  const days = lines.flatMap((line) => (line.spentOn === null ? [] : [line.spentOn]));
  const summary = sentSummary({ days, count: lines.length, askedOn: request.askedOn }, detail.today);
  const paid = toPay(request.amount, lines);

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

  /** «Quitar»: the server takes a recent proof, so `removeLine` asks for the face every time (`withFreshProof`). */
  async function remove(line: ExpenseLine) {
    setRemoving(null);
    setNotice(null);
    try {
      const result = await removeLine(session, request.id, line.id, setSession);
      if (result.kind === "refused") {
        setNotice(result.fields["request"] ?? Object.values(result.fields)[0] ?? "No se pudo quitar este gasto.");
        return;
      }
      await onChanged();
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "cancelled")) setNotice(errorMessage(error));
    }
  }

  return (
    <View style={styles.page}>
      <Screen title={request.reason} onBack={() => {
        router.back();
      }}>
        <View style={[styles.card, { backgroundColor: Platform.OS === "android" ? theme.container : theme.card, borderRadius: radius.card }]}>
          {paid === null ? null : <Text style={[styles.paidLabel, { color: theme.ink2 }]}>{request.status === "settled" ? "Le pagaron" : "Le pagarán"}</Text>}
          <Text style={[styles.amount, { color: theme.ink }]}>{money(paid ?? request.amount)}</Text>
          <Text style={[styles.summary, { color: theme.ink2 }]}>{paid === null || toCents(paid) === toCents(request.amount) ? summary : `Pidió ${money(request.amount)} · ${summary}`}</Text>
          <StepsCard steps={reimbursementSteps(request, lines)} />
          {holder === null ? null : <Text style={[styles.holder, { color: theme.ink2 }]}>{holder}</Text>}
        </View>
        <ListGroup title="Gastos">
          <View style={styles.lines}>
            {lines.map((line, index) => {
              const actions = lineActions(detail, line);
              const receipt = lineReceipt(line.receipts);
              const attach = () => {
                router.push({ pathname: "/expenses/capture", params: { attach: line.id, request: request.id } });
              };
              return (
                <PendingRow
                  key={line.id}
                  first={index === 0}
                  category={line.category}
                  line={line.spentOn === null ? receiptsWords(line.receipts) : rowLine(line.spentOn, receipt, detail.today, "list")}
                  amount={lineAmount(line)}
                  asked={lineAmount(line) === line.amount ? null : line.amount}
                  verdict={lineVerdict(line)}
                  receipt={receipt}
                  note={lineNote(line)}
                  onAdd={actions.replace && receipt === null ? attach : null}
                  onReplace={actions.replace && receipt !== null ? attach : null}
                  onRemove={actions.remove ? () => {
                    setRemoving(line);
                  } : null}
                />
              );
            })}
          </View>
        </ListGroup>
        {notice === null ? null : <Note kind="warn">{notice}</Note>}
        {detail.canCancel ? <Button kind="plain" danger title="Cancelar este reembolso" disabled={busy} onPress={() => {
          setAsking(true);
        }} /> : null}
      </Screen>
      {asking ? (
        <Dialog
          title={`¿Cancelar el reembolso de ${money(request.amount)}?`}
          body="Ya no lo revisará nadie. Sus gastos no regresan a «Por enviar» y sus facturas quedan libres para usarlas otra vez."
          buttons={[
            { label: "No", onPress: () => { setAsking(false); } },
            { label: "Sí, cancelar", primary: true, danger: true, onPress: () => void cancel() },
          ]}
        />
      ) : null}
      {removing === null ? null : (
        <RemoveDialog category={removing.category} amount={removing.amount} body={REMOVE_WORDS.line} onRemove={() => void remove(removing)} onKeep={() => {
          setRemoving(null);
        }} />
      )}
    </View>
  );
}

/** One request of the person: a reimbursement sent, or an advance (its own page). */
export default function DetailScreen() {
  const session = useSession((state) => state.session);
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useExpenseRequest(session, id);
  const back = () => {
    router.back();
  };

  if (session === null || data === undefined) {
    return (
      <LoadState
        error={error}
        onRetry={() => void refetch()}
        onBack={back}
        absent={{ title: "No encontramos esta solicitud", detail: "Puede que ya no exista. Vuelva a Mis gastos para ver sus solicitudes." }}
      />
    );
  }
  const onChanged = () => queryClient.invalidateQueries({ queryKey: ["expenses"] });
  // Read before, and reading it again found no signal: the page stays, and nothing goes until it comes back.
  const offline = error instanceof ApiError && error.code === "network_error";
  if (data.request.kind === "advance") return <AdvanceScreen session={session} detail={data} offline={offline} onChanged={onChanged} />;
  return <ReimbursementDetail session={session} detail={data} onChanged={onChanged} />;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  card: { padding: spacing.md, gap: 10 },
  paidLabel: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  amount: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 46, fontVariant: ["tabular-nums"] },
  summary: { fontSize: 15, lineHeight: 20, marginTop: -6 },
  holder: { fontSize: 14, lineHeight: 19 },
  lines: { paddingHorizontal: spacing.md },
});
