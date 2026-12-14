import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PendingRow, queuedRow, type RowNote } from "./pending-row";
import { NothingSpent } from "./nothing-spent";
import { RemoveDialog, REMOVE_WORDS } from "./remove-dialog";
import { SentStamp } from "./sent-stamp";
import { StepsCard } from "./steps-card";
import { discardExpense, useExpenseQueue } from "../../hooks/use-expense-queue";
import { useExpenseRequest } from "../../hooks/use-expenses";
import { useHome } from "../../hooks/use-home";
import { useSession } from "../../hooks/use-session";
import { Badge } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { Dialog } from "../../lib/components/Dialog";
import { ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { Note } from "../../lib/components/Note";
import { Screen } from "../../lib/components/Screen";
import { TextField } from "../../lib/components/TextField";
import { ThumbButton } from "../../lib/components/ThumbButton";
import { ApiError } from "../../lib/api";
import { errorMessage } from "../../lib/error-messages";
import { removeLine, submitProof } from "../../lib/expense-advances";
import { pesos, refusalsById, toCents } from "../../lib/expense-form";
import { advanceResult, advanceSteps } from "../../lib/expense-steps";
import { acceptedNote, advanceAskedLine, advanceHolderLine, lineReceipt, lineVerdict, missingProofLine, money, proofDueLine, proofStampWords, QUEUE_WORDS, receiptsWords, rowLine, statusWords } from "../../lib/expense-words";
import { cancelExpense, lineActions, type Balance, type ExpenseDetail, type ExpenseLine } from "../../lib/expenses";
import { fonts, radius, spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

/** The expense «Quitar» asks about: a line the server has, or one on the phone it did not take. */
interface Removing {
  on: "server" | "phone";
  id: string;
  category: string;
  amount: string;
}

/** It can be cancelled only while no one handed the money. */
const CANCELLABLE = ["awaiting_manager", "awaiting_accounting"];
const DOCK_GAP = 16;
const REASON_MAX = 1000;
const OVERRUN = "Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó.";

/** What went in «Enviar comprobación»: what the server has of the advance, and when. */
interface ProofSent {
  amount: string;
  count: number;
  released: string;
  at: Date;
}

/** «Comprobación enviada»: the stamp, with how much in how many expenses of how much was handed. */
function ProofStamp({ session, sent, onDone }: { session: WorkerSession; sent: ProofSent; onDone: () => void }) {
  const home = useHome(session);
  const words = proofStampWords(sent);
  return (
    <SentStamp
      title={words.title}
      top={words.top}
      label={`Sello: comprobación enviada, ${money(sent.amount)}`}
      at={sent.at}
      company={home.data?.company.name ?? null}
      timezone={home.data?.day?.timezone ?? "America/Mexico_City"}
      words={{ body: words.body, after: words.after }}
      onDone={onDone}
    />
  );
}

interface AdvanceScreenProps {
  session: WorkerSession;
  detail: ExpenseDetail;
  /** It was read before, and reading it again found no signal: nothing goes until it comes back. */
  offline: boolean;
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

/** Under an expense: its day and what proves it; what accounting decided goes under the amount (`lineVerdict`). */
function reviewedLine(line: ExpenseDetail["lines"][number], today: string): string {
  return line.spentOn === null ? receiptsWords(line.receipts) : rowLine(line.spentOn, lineReceipt(line.receipts), today, "list");
}

/** The amount of an expense, and what was asked struck through when accounting accepted less. */
function shownAmount(line: ExpenseLine): { amount: string; asked: string | null } {
  if (line.status !== "accepted" || line.accepted === null) return { amount: line.amount, asked: null };
  return { amount: line.accepted, asked: acceptedNote(line.amount, line.accepted) === null ? null : line.amount };
}

/**
 * How an advance ended (GV2Anticipo «El resultado»), by what the server says of it: what to return, what we pay (as a
 * reimbursement of its own, read to say when it was paid) or exact; then each expense, accepted or rejected with why.
 */
function ClosedAdvance({ session, detail, balance }: { session: WorkerSession; detail: ExpenseDetail; balance: Balance & { outcome: NonNullable<Balance["outcome"]> } }) {
  const theme = useTheme();
  const child = useExpenseRequest(session, balance.shortfallId ?? "", balance.outcome === "pay" && balance.shortfallId !== null);
  const result = advanceResult(balance, detail.request.status, child.data?.request.status ?? null);
  const lines = detail.lines.filter((line) => line.phase === "actual");
  const done = result.steps.kind === "steps" && result.steps.next === null;
  return (
    <View style={styles.page}>
      <Screen title="Anticipo" onBack={() => {
        router.back();
      }}>
        <View style={[styles.card, { backgroundColor: Platform.OS === "android" ? theme.container : theme.card, borderRadius: radius.card }]}>
          <View style={styles.resultHead}>
            <Text style={[styles.kicker, { color: theme.ink2 }]}>{result.title}</Text>
            <Badge label={result.badge} tone={done ? "success" : "warning"} />
          </View>
          <Text style={[styles.amount, { color: theme.ink }]}>{money(result.amount)}</Text>
          <Text style={[styles.summary, { color: theme.ink2 }]}>{result.line}</Text>
          <StepsCard steps={result.steps} />
          {result.note === null ? null : <Text style={[styles.holder, { color: theme.ink2 }]}>{result.note}</Text>}
        </View>
        <ListGroup title={`Gastos del anticipo · ${String(lines.length)}`}>
          <View style={styles.lines}>
            {lines.map((line, index) => (
              <PendingRow
                key={line.id}
                first={index === 0}
                category={line.category}
                line={reviewedLine(line, detail.today)}
                {...shownAmount(line)}
                verdict={lineVerdict(line)}
                receipt={lineReceipt(line.receipts)}
                note={closedNote(line)}
              />
            ))}
          </View>
        </ListGroup>
      </Screen>
    </View>
  );
}

/** How much accounting accepted of a line, in amber, when it was less than asked (`acceptedNote`). */
function acceptedRowNote(line: ExpenseLine): RowNote | null {
  const text = acceptedNote(line.amount, line.accepted);
  return text === null ? null : { text, tone: "warn" };
}

/** What a line of a closed advance says under it: why it was rejected (red), or how much was accepted when less (amber). */
function closedNote(line: ExpenseLine): RowNote | null {
  if (line.status === "rejected") return { text: line.rejectionReason ?? "Se rechazó este comprobante.", tone: "danger" };
  return acceptedRowNote(line);
}

/**
 * An advance handed (GV2Anticipo «Entregado»): how much, what is proven and what is left, until when; its expenses, the ones
 * still on the phone first, each without receipt with «Agregar», another receipt («Cambiar comprobante») and «Quitar» while
 * it takes expenses, «Corregir» and «Quitar» on one the server did not take; and «Agregar gasto», which keeps the new one in it.
 */
function DeliveredAdvance({ session, detail, balance, offline, onChanged }: { session: WorkerSession; detail: ExpenseDetail; balance: Balance; offline: boolean; onChanged: () => Promise<unknown> }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const setSession = useSession((state) => state.setSession);
  const entries = useExpenseQueue((state) => state.entries);
  const uploading = useExpenseQueue((state) => state.uploading);
  const [dock, setDock] = useState(0);
  const [whys, setWhys] = useState<Record<string, string>>({});
  const [asked, setAsked] = useState(false);
  const [byId, setById] = useState<Record<string, Record<string, string>>>({});
  // The expenses the server said pass the policy without a why, though it did not flag them: they ask why too.
  const [askedWhy, setAskedWhy] = useState<ReadonlySet<string>>(() => new Set());
  const [general, setGeneral] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<ProofSent | null>(null);
  const [removing, setRemoving] = useState<Removing | null>(null);
  const { request } = detail;
  const lines = detail.lines.filter((line) => line.phase === "actual");
  const mine = entries.filter((entry) => entry.target.kind === "advance" && entry.target.requestId === request.id);
  const queued = mine.map((entry) => ({ ...queuedRow(entry, detail.categories, uploading, detail.today), kept: entry.state === "kept" }));
  // One the server did not take (`kept`) waits on the person, not on signal: it shows, but it does not hold the proof back.
  const waiting = mine.some((entry) => entry.state === "queued");
  const missing = missingProofLine(lines.filter((line) => lineReceipt(line.receipts) === null).map((line) => line.category));
  const adding = detail.canAddProof;
  // The reason of the cap is asked here, at «Enviar comprobación», for each expense past it that says nothing yet (P14).
  const flagged = lines.filter((line) => (line.exceedsPolicy && line.overrunReason === null) || askedWhy.has(line.id));
  const sendable = detail.canSubmitProof && detail.missingReceipts === 0 && !waiting && !offline;
  async function send() {
    if (flagged.length > 0 && !asked) {
      setAsked(true);
      return;
    }
    const empty = flagged.filter((line) => (whys[line.id] ?? "").trim() === "");
    if (empty.length > 0) {
      setById(Object.fromEntries(empty.map((line) => [line.id, { overrun_reason: OVERRUN }])));
      return;
    }
    setBusy(true);
    setById({});
    setGeneral([]);
    setNotice(null);
    try {
      const result = await submitProof(session, request.id, Object.fromEntries(flagged.map((line) => [line.id, whys[line.id] ?? ""])), setSession);
      if (result.kind === "sent") {
        const total = lines.reduce((sum, line) => sum + (toCents(line.amount) ?? 0), 0);
        setSent({ amount: pesos(total), count: lines.length, released: balance.released, at: new Date() });
        // Read again now: the stamp may be closed without «Listo».
        void onChanged();
        return;
      }
      const refused = refusalsById(result.fields, "lines");
      const why = Object.keys(refused.byId).filter((id) => refused.byId[id]?.["overrun_reason"] !== undefined);
      setById(refused.byId);
      if (why.length > 0) {
        setAskedWhy((current) => new Set([...current, ...why]));
        setAsked(true);
      }
      setGeneral(Object.values(refused.general));
    } catch (error) {
      if (error instanceof ApiError && error.code === "cancelled") return;
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  /**
   * «Quitar»: one on the phone goes from the phone alone, without the face; a line the server has takes a recent proof there,
   * so `removeLine` asks for the face every time (`withFreshProof`).
   */
  async function remove(chosen: Removing) {
    setRemoving(null);
    setNotice(null);
    try {
      if (chosen.on === "phone") {
        await discardExpense(session.slug, chosen.id);
        return;
      }
      const result = await removeLine(session, request.id, chosen.id, setSession);
      if (result.kind === "refused") {
        setNotice(result.fields["request"] ?? Object.values(result.fields)[0] ?? "No se pudo quitar este gasto.");
        return;
      }
      await onChanged();
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "cancelled")) setNotice(errorMessage(error));
    }
  }

  if (sent !== null) {
    return <ProofStamp session={session} sent={sent} onDone={() => {
      void onChanged();
      setSent(null);
    }} />;
  }

  const capture = (params: Record<string, string>) => {
    router.push({ pathname: "/expenses/capture", params: { advance: request.id, ...params } });
  };

  return (
    <View style={styles.page}>
      <Screen title="Anticipo" onBack={() => {
        router.back();
      }}>
        <View style={[styles.card, { backgroundColor: Platform.OS === "android" ? theme.container : theme.card, borderRadius: radius.card }]}>
          <Text style={[styles.kicker, { color: theme.ink2 }]}>{`${request.status === "released" ? "Entregado" : statusWords(request)} · ${request.reason}`}</Text>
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
              <PendingRow
                key={row.key}
                first={index === 0}
                category={row.category}
                line={row.line}
                amount={row.amount}
                receipt={row.receipt}
                phase={row.phase}
                onCorrect={row.kept ? () => {
                  router.push({ pathname: "/expenses/capture", params: { edit: row.key } });
                } : null}
                onRemove={row.kept ? () => {
                  setRemoving({ on: "phone", id: row.key, category: row.category, amount: row.amount });
                } : null}
              />
            ))}
            {lines.map((line, index) => {
              const receipt = lineReceipt(line.receipts);
              const refused = byId[line.id] ?? {};
              const why = refused["overrun_reason"];
              // Why accounting rejected it first, then what the server just refused.
              const others = [
                ...(line.status === "rejected" ? [line.rejectionReason ?? "Se rechazó este comprobante."] : []),
                ...Object.entries(refused).filter(([field]) => field !== "overrun_reason").map(([, message]) => message),
              ];
              const asking = (asked && flagged.includes(line)) || why !== undefined;
              // A line already sent changes its receipt or goes; its amount, category or day are not corrected here.
              const actions = lineActions(detail, line);
              const attach = () => {
                router.push({ pathname: "/expenses/capture", params: { attach: line.id, request: request.id } });
              };
              return (
                <View key={line.id}>
                  <PendingRow
                    first={queued.length + index === 0}
                    category={line.category}
                    line={line.spentOn === null ? receiptsWords(line.receipts) : rowLine(line.spentOn, receipt, detail.today, "list")}
                    {...shownAmount(line)}
                    verdict={lineVerdict(line)}
                    receipt={receipt}
                    note={others.length === 0 ? acceptedRowNote(line) : { text: others.join(" "), tone: "danger" }}
                    onAdd={actions.replace && receipt === null ? attach : null}
                    onReplace={actions.replace && receipt !== null ? attach : null}
                    onRemove={actions.remove && !offline ? () => {
                      setRemoving({ on: "server", id: line.id, category: line.category, amount: line.amount });
                    } : null}
                  />
                  {asking ? (
                    <View style={styles.why}>
                      <TextField label="¿Por qué se pasó?" value={whys[line.id] ?? ""} multiline maxLength={REASON_MAX} error={why} onChange={(text) => {
                        setWhys((current) => ({ ...current, [line.id]: text }));
                        setById((current) => ({ ...current, [line.id]: Object.fromEntries(Object.entries(current[line.id] ?? {}).filter(([field]) => field !== "overrun_reason")) }));
                      }} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </ListGroup>
        {missing === null ? null : <Text style={[styles.missing, { color: theme.warn }]}>{missing}</Text>}
        {request.status === "in_review" ? <Note kind="info">Contabilidad revisa cada comprobante.</Note> : null}
        {offline ? <Note kind="info">{QUEUE_WORDS.offline}</Note> : null}
        {general.map((message) => <Note key={message} kind="warn">{message}</Note>)}
        {notice === null ? null : <Note kind="warn">{notice}</Note>}
        {detail.canSubmitProof || detail.canAddProof ? <Button title="Enviar comprobación" disabled={busy || !sendable} onPress={() => void send()} /> : null}
        {detail.canDeclareNothing && mine.length === 0 && !offline ? <NothingSpent session={session} requestId={request.id} amount={balance.released} onChanged={onChanged} /> : null}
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
      {removing === null ? null : (
        <RemoveDialog category={removing.category} amount={removing.amount} body={removing.on === "phone" ? REMOVE_WORDS.phone : REMOVE_WORDS.line} onRemove={() => void remove(removing)} onKeep={() => {
          setRemoving(null);
        }} />
      )}
    </View>
  );
}

/**
 * An advance (GV2Anticipo): asked and waiting («En espera»): the card with how much, what for and which days, the steps Su jefe ·
 * Contabilidad · Entregado and who has it; what it estimated by concept; and «Cancelar este anticipo» while no one handed it.
 */
export function AdvanceScreen({ session, detail, offline, onChanged }: AdvanceScreenProps) {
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

  if (balance !== null && balance.outcome !== null) return <ClosedAdvance session={session} detail={detail} balance={{ ...balance, outcome: balance.outcome }} />;
  if (request.released !== null && balance !== null) return <DeliveredAdvance session={session} detail={detail} balance={balance} offline={offline} onChanged={onChanged} />;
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
  why: { paddingBottom: spacing.sm },
  resultHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  dock: { position: "absolute", left: Platform.OS === "android" ? 16 : 20, right: Platform.OS === "android" ? 16 : 20 },
});
