import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PendingRow, type RowNote } from "./pending-row";
import { useExpenses } from "../../hooks/use-expenses";
import { useHome } from "../../hooks/use-home";
import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { Button } from "../../lib/components/Button";
import { Note } from "../../lib/components/Note";
import { Icon, ICONS } from "../../lib/components/Icon";
import { LoadState } from "../../lib/components/LoadState";
import { Enter } from "../../lib/components/Motion";
import { Sheet } from "../../lib/components/Sheet";
import { Stamp } from "../../lib/components/Stamp";
import { stampParts } from "../../lib/day";
import { TextField } from "../../lib/components/TextField";
import { sendReimbursement } from "../../lib/expense-drafts";
import { overrunBy, refusalsById, toCents } from "../../lib/expense-form";
import { errorMessage } from "../../lib/error-messages";
import { money, overrunLine, rowLine, sentStampWords } from "../../lib/expense-words";
import { fetchExpenseRequest, type Draft, type Expenses } from "../../lib/expenses";
import { MIN_TOUCH_TARGET, spacing, type, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

const REASON_MIN = 5;
const REASON_MAX = 1000;
const MISSING = "Falta comprobante. Sin él no entra en este reembolso.";

/** A reimbursement the server took: what the stamp says. */
export interface SentReimbursement {
  id: string;
  amount: string;
  count: number;
  at: Date;
}

interface SendFormProps {
  session: WorkerSession;
  expenses: Expenses & { offline: boolean };
  onSent: (sent: SentReimbursement) => void;
}

const MAYBE_SENT = "Puede que ya se haya enviado. Revise «Enviados» antes de pedirlo otra vez.";
const GONE = "Uno de estos gastos ya no está en «Por enviar». Revise la lista y vuelva a pedirlo.";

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
export function SendForm({ session, expenses, onSent }: SendFormProps) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const setSession = useSession((state) => state.setSession);
  const drafts = expenses.pending.data;
  const ready = drafts.filter((draft) => draft.receipt !== null);
  const [reason, setReason] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(ready.slice(0, expenses.limits.maxLines).map((draft) => draft.id)));
  const [whys, setWhys] = useState<Record<string, string>>(() => Object.fromEntries(drafts.map((draft) => [draft.id, draft.overrunReason ?? ""])));
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);
  const [byId, setById] = useState<Record<string, Record<string, string>>>({});
  const [general, setGeneral] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ text: string; review: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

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

  async function send() {
    if (reason.trim().length < REASON_MIN) {
      setReasonError(`Escriba al menos ${String(REASON_MIN)} letras.`);
      return;
    }
    setReasonError(undefined);
    setById({});
    setGeneral([]);
    setNotice(null);
    setBusy(true);
    const flagged = included.filter((draft) => draft.exceedsPolicy || excessOf(draft, expenses) !== null);
    const overrunReasons = Object.fromEntries(flagged.map((draft) => [draft.id, whys[draft.id] ?? ""]));
    try {
      const result = await sendReimbursement(session, { pendingIds: included.map((draft) => draft.id), reason, overrunReasons }, setSession);
      if (result.kind === "sent") {
        onSent({ id: result.id, amount: pesos(total), count: included.length, at: new Date() });
        return;
      }
      if (result.kind === "gone") {
        setNotice({ text: GONE, review: false });
        void queryClient.invalidateQueries({ queryKey: ["expenses"] });
        return;
      }
      const refused = refusalsById(result.fields, "pending");
      setById(refused.byId);
      setReasonError(refused.general["reason"]);
      setGeneral(Object.entries(refused.general).filter(([key]) => key !== "reason").map(([, message]) => message));
    } catch (error) {
      if (error instanceof ApiError && error.code === "cancelled") return;
      if (error instanceof ApiError && error.code === "network_error") setNotice({ text: MAYBE_SENT, review: true });
      else setNotice({ text: errorMessage(error), review: false });
    } finally {
      setBusy(false);
    }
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
                error={Object.values(byId[draft.id] ?? {}).join(" ") || null}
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
      {general.map((message) => <Note key={message} kind="warn">{message}</Note>)}
      {notice === null ? null : (
        <Note kind="warn">
          <View style={styles.notice}>
            <Text style={[styles.noticeText, { color: theme.warn }]}>{notice.text}</Text>
            {notice.review ? <Button kind="plain" small title="Revisar" onPress={() => {
              void queryClient.invalidateQueries({ queryKey: ["expenses"] });
              router.back();
            }} /> : null}
          </View>
        </Note>
      )}
      <Button title={`Pedir reembolso de ${money(pesos(total))}`} disabled={busy || included.length === 0} onPress={() => void send()} />
    </Sheet>
  );
}

const ANDROID = Platform.OS === "android";

/**
 * «Reembolso pedido» (GV2Enviar): the stamp falls on the company's band with the hour it went, and says who reviews it first;
 * «Listo» goes back to the list, read again, with the new one on top of «Enviados».
 */
function ReimbursementSent({ sent, company, timezone, approver }: { sent: SentReimbursement; company: string | null; timezone: string; approver: string | null | undefined }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const words = sentStampWords({ amount: sent.amount, count: sent.count, approver: approver ?? null });
  const parts = stampParts(sent.at, timezone);
  const bottom = (company === null ? parts.date : `${company} · ${parts.date}`).toUpperCase();
  return (
    <View style={[styles.page, { backgroundColor: theme.page }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 96 }} bounces={false}>
        <View style={[styles.band, { backgroundColor: theme.band, paddingTop: insets.top + (ANDROID ? 24 : 20) }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.onBand }]}>{words.title}</Text>
          <Stamp time={parts.time} top={words.top} bottom={bottom} ink={theme.onBand} size={224} label={`Sello: reembolso pedido, ${money(sent.amount)}, a las ${parts.time}`} />
        </View>
        {approver === undefined ? null : (
          <Enter index={1}>
            <View style={styles.words}>
              <Text style={[styles.body, { color: theme.ink }]}>{words.body}</Text>
              <Text style={[styles.body, { color: theme.ink2 }]}>{words.after}</Text>
            </View>
          </Enter>
        )}
      </ScrollView>
      <View style={[styles.foot, { bottom: insets.bottom + (ANDROID ? 16 : 8), left: ANDROID ? 16 : 20, right: ANDROID ? 16 : 20 }]}>
        <Button title="Listo" onPress={() => {
          void queryClient.invalidateQueries({ queryKey: ["expenses"] });
          router.back();
        }} />
      </View>
    </View>
  );
}

/** `expenses/send`: the form, then the stamp once the server took it. */
export default function SendScreen() {
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useExpenses(session, 1);
  const home = useHome(session);
  const [sent, setSent] = useState<SentReimbursement | null>(null);
  // undefined while who reviews it is read; null when it cannot be read (the stamp names no one).
  const [approver, setApprover] = useState<string | null | undefined>(undefined);

  if (sent !== null) {
    return <ReimbursementSent sent={sent} company={home.data?.company.name ?? null} timezone={home.data?.day?.timezone ?? "America/Mexico_City"} approver={approver} />;
  }
  if (session === null || data === undefined) {
    return <LoadState error={error} onRetry={() => void refetch()} onBack={() => {
      router.back();
    }} absent={{ title: "Gastos ya no está disponible", detail: "Su empresa ya no ofrece Gastos en la app. Si cree que es un error, avise a Recursos Humanos." }} />;
  }
  return (
    <SendForm session={session} expenses={data} onSent={(done) => {
      setSent(done);
      // Face ID may have renewed the session while sending: the newest one reads who has it.
      const current = useSession.getState().session ?? session;
      fetchExpenseRequest(current.slug, current.token, done.id).then((detail) => {
        setApprover(detail.request.approver);
      }, () => {
        setApprover(null);
      });
    }} />
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  band: { alignItems: "center", gap: 18, paddingHorizontal: 20, paddingBottom: 40 },
  title: { ...type.headline, textAlign: "center" },
  words: { paddingHorizontal: 24, paddingTop: 22, gap: 6 },
  body: { fontSize: 15, lineHeight: 20 },
  foot: { position: "absolute" },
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
  notice: { gap: spacing.xs, alignItems: "flex-start" },
  noticeText: { fontSize: 15, lineHeight: 20 },
});
