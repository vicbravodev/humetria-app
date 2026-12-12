import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useExpenseRequest } from "../../hooks/use-expenses";
import { useSession } from "../../hooks/use-session";
import { Badge } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { Dialog } from "../../lib/components/Dialog";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { Screen } from "../../lib/components/Screen";
import { errorMessage } from "../../lib/error-messages";
import { EXPENSE_STATUS_TONE, money, receiptsWords } from "../../lib/expense-words";
import { cancelExpense, type ExpenseDetail, type ExpenseLine } from "../../lib/expenses";
import { MIN_TOUCH_TARGET, spacing, useTheme } from "../../lib/tokens";
import { dateSpan } from "../../lib/vacation-words";
import type { WorkerSession } from "../../types/worker";

function day(date: string): string {
  return dateSpan(date, date);
}

/** Who has it now and when it moves on, while a manager has it. */
function approverLine(request: ExpenseDetail["request"]): string | null {
  if (request.approver === null) return null;
  const days = request.escalationDays;
  if (days === null) return `La tiene ${request.approver}.`;
  return `La tiene ${request.approver}. Si no responde en ${days === 1 ? "1 día hábil" : `${String(days)} días hábiles`}, pasa a quien sigue.`;
}

/** What was handed of an advance and until when to prove it. */
function advanceLine(request: ExpenseDetail["request"]): string | null {
  if (request.released === null) return null;
  const due = request.proofDueOn === null ? "" : ` · compruébelo a más tardar el ${day(request.proofDueOn)}`;
  return `Entregado: ${money(request.released)}${due}`;
}

function Facts({ request }: { request: ExpenseDetail["request"] }) {
  const approver = approverLine(request);
  const advance = advanceLine(request);
  return (
    <ListGroup>
      <ListRow first title="Motivo" subtitle={request.reason} />
      {request.project === null ? null : <ListRow title="Proyecto" subtitle={request.project} />}
      <ListRow title="Fechas" subtitle={dateSpan(request.startsOn, request.endsOn)} />
      <ListRow title="La pidió" subtitle={day(request.askedOn)} />
      {approver === null ? null : <ListRow title="Quién la tiene" subtitle={approver} />}
      {advance === null ? null : <ListRow title="Anticipo" subtitle={advance} />}
      {request.overdue ? <ListRow title="Vencido" subtitle="El plazo para comprobarlo ya pasó." /> : null}
      {request.returned === null ? null : <ListRow title="Devolución" subtitle={money(request.returned)} />}
    </ListGroup>
  );
}

/** One expense: what, how much, when, what proves it, and what accounting or the policy said of it. */
function LineItem({ line, first }: { line: ExpenseLine; first: boolean }) {
  const theme = useTheme();
  const facts = [line.spentOn === null ? null : day(line.spentOn), receiptsWords(line.receipts), line.invoice?.issuer ?? null].filter((fact) => fact !== null);
  return (
    <View accessible style={[styles.line, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}>
      <Text style={[styles.lineTitle, { color: theme.foreground }]}>{`${line.category} · ${money(line.amount)}`}</Text>
      <Text style={[styles.lineText, { color: theme.mutedForeground }]}>{facts.join(" · ")}</Text>
      {line.description === null ? null : <Text style={[styles.lineText, { color: theme.mutedForeground }]}>{line.description}</Text>}
      {line.exceedsPolicy && line.overrunReason !== null ? <Text style={[styles.lineText, { color: theme.mutedForeground }]}>{`Pasa de su política: ${line.overrunReason}`}</Text> : null}
      {line.status === "accepted" && line.accepted !== null && line.accepted !== line.amount ? (
        <Text style={[styles.lineText, { color: theme.mutedForeground }]}>{`Aceptado: ${money(line.accepted)}`}</Text>
      ) : null}
      {line.status === "rejected" ? <Text style={[styles.lineText, { color: theme.danger }]}>{`Rechazado: ${line.rejectionReason ?? "sin motivo"}`}</Text> : null}
    </View>
  );
}

function Detail({ session, detail, sent, onChanged }: { session: WorkerSession; detail: ExpenseDetail; sent: boolean; onChanged: () => Promise<unknown> }) {
  const setSession = useSession((state) => state.setSession);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { request, lines } = detail;
  const rejected = lines.some((line) => line.status === "rejected");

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
      // An advance with money handed is not cancelled but «Por devolver»: the page shows what the server says now.
      await onChanged();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.page}>
      <Screen title={`${request.kindLabel} de ${money(request.amount)}`} onBack={() => {
        router.back();
      }}>
        <View style={styles.badge}><Badge label={request.statusLabel} tone={EXPENSE_STATUS_TONE[request.status] ?? "muted"} /></View>
        {sent ? <Note kind="ok">Solicitud enviada. Le avisamos cuando le respondan.</Note> : null}
        <Facts request={request} />
        <ListGroup title="Gastos">
          {lines.map((line, index) => <LineItem key={line.id} line={line} first={index === 0} />)}
        </ListGroup>
        {detail.canAddProof || detail.canSubmitProof ? <Note kind="info">Para comprobar este anticipo, continúe en el portal web de Humetría.</Note> : null}
        {rejected ? <Note kind="info">Para reemplazar o quitar un comprobante rechazado, continúe en el portal web de Humetría.</Note> : null}
        {notice === null ? null : <Note kind="warn">{notice}</Note>}
        {detail.canCancel ? <Button kind="plain" danger title="Cancelar solicitud" disabled={busy} onPress={() => {
          setAsking(true);
        }} /> : null}
      </Screen>
      {asking ? (
        <Dialog
          title="¿Cancelar esta solicitud?"
          body="Ya no la revisará nadie. Si la necesita después, tendrá que pedirla de nuevo."
          buttons={[
            { label: "No", onPress: () => { setAsking(false); } },
            { label: "Sí, cancelar", primary: true, danger: true, onPress: () => void cancel() },
          ]}
        />
      ) : null}
    </View>
  );
}

/** One request of the person: what it asks, who has it, each expense with its receipt, and «Cancelar solicitud». */
export default function DetailScreen() {
  const session = useSession((state) => state.session);
  const queryClient = useQueryClient();
  const { id, sent } = useLocalSearchParams<{ id: string; sent?: string }>();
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
  return <Detail session={session} detail={data} sent={sent === "1"} onChanged={() => queryClient.invalidateQueries({ queryKey: ["expenses"] })} />;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  badge: { flexDirection: "row", marginTop: -8 },
  line: { minHeight: MIN_TOUCH_TARGET + 12, paddingHorizontal: spacing.md, paddingVertical: 10, gap: 2 },
  lineTitle: { fontSize: 17, fontWeight: "400" },
  lineText: { fontSize: 14, fontWeight: "400" },
});
