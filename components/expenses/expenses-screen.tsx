import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PendingRow, queuedRow } from "./pending-row";
import { RemoveDialog, REMOVE_WORDS } from "./remove-dialog";
import { discardExpense, useExpenseQueue } from "../../hooks/use-expense-queue";
import { useExpenses } from "../../hooks/use-expenses";
import { useSession } from "../../hooks/use-session";
import { Badge } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { Screen } from "../../lib/components/Screen";
import { ThumbButton } from "../../lib/components/ThumbButton";
import { errorMessage } from "../../lib/error-messages";
import { deletePending } from "../../lib/expense-drafts";
import { EXPENSE_STATUS_TONE, money, pendingFooter, proofDueLine, QUEUE_WORDS, rowLine, rowSubtitle, sentLine, statusWords } from "../../lib/expense-words";
import type { ExpenseRow, Expenses, OpenAdvance } from "../../lib/expenses";
import { enterFade, enterRow, REDUCED_FADE } from "../../lib/motion";
import { fonts, MIN_TOUCH_TARGET, radius, spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

/** A rejected receipt is said on the row of its reimbursement; tapping it opens the request. */
const FIX_LINE = "Le rechazaron un comprobante. Tóquelo para cambiarlo.";
const DOCK_GAP = 16;

/** Rows enter rising 8 px, one after the other; with «reduce motion» they only fade, 150 ms (sV2Movimiento). */
function useEntering() {
  const reduced = useReducedMotion();
  return {
    row: (index: number) => (reduced ? FadeIn.duration(REDUCED_FADE) : enterRow(index)),
    change: () => (reduced ? FadeIn.duration(REDUCED_FADE) : enterFade()),
  };
}

/** An advance whose money was given (P13 «Entregado»): what is left to prove and until when; it opens the advance. */
function AdvanceCard({ advance, today }: { advance: OpenAdvance; today: string }) {
  const theme = useTheme();
  const title = `Entregado · ${advance.reason}`;
  const due = advance.proofDueOn === null ? null : proofDueLine(advance.proofDueOn, today);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, Le quedan por comprobar ${money(advance.left)}${due === null ? "" : `, ${due}`}`}
      android_ripple={{ color: theme.separator }}
      style={[styles.card, styles.advance, { backgroundColor: Platform.OS === "android" ? theme.container : theme.card, borderRadius: radius.card }]}
      onPress={() => {
        router.push({ pathname: "/expenses/[id]", params: { id: advance.id } });
      }}
    >
      <View style={styles.advanceHead}>
        <Text style={[styles.advanceTitle, { color: theme.ink }]}>{title}</Text>
        <Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />
      </View>
      <View style={styles.advanceLeft}>
        <Text style={[styles.count, { color: theme.ink2 }]}>Le quedan por comprobar</Text>
        <Text style={[styles.total, { color: theme.ink }]}>{money(advance.left)}</Text>
      </View>
      {due === null ? null : <Text style={[styles.count, { color: theme.ink2 }]}>{due}</Text>}
    </Pressable>
  );
}

/** The expense «Quitar» asks about: on the server («Por enviar») or on the phone (not taken). */
interface Removing {
  on: "server" | "phone";
  id: string;
  category: string;
  amount: string;
}

/**
 * «Por enviar · También en el portal web» (GV2Lista): what waits on the phone first, then what the server keeps; under it how
 * many, how many without receipt, the server's total (never with the phone's) and «Pedir reembolso».
 */
function ToSend({ session, expenses }: { session: WorkerSession; expenses: Expenses & { offline: boolean } }) {
  const theme = useTheme();
  const entering = useEntering();
  const client = useQueryClient();
  const [removing, setRemoving] = useState<Removing | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const entries = useExpenseQueue((state) => state.entries);
  const uploading = useExpenseQueue((state) => state.uploading);
  const mine = entries.filter((entry) => entry.target.kind === "pending");
  const queued = mine.map((entry) => ({ ...queuedRow(entry, expenses.categories, uploading, expenses.today), kept: entry.state === "kept" }));
  const saved = expenses.pending.data;
  if (queued.length === 0 && saved.length === 0) return null;
  const sendable = saved.some((draft) => draft.receipt !== null) && !expenses.frozen && !expenses.offline;
  const adding = !expenses.frozen;
  // Taking one off goes with the session alone: no face (§3.6). Gastos off in the center refuses it, and it needs signal.
  const removable = !expenses.frozen && !expenses.offline;

  async function remove(chosen: Removing) {
    setRemoving(null);
    setNotice(null);
    try {
      // One on the phone goes from the phone alone.
      if (chosen.on === "phone") {
        await discardExpense(session.slug, chosen.id);
        return;
      }
      const result = await deletePending(session, chosen.id);
      if (result.kind === "refused") {
        setNotice(result.fields["request"] ?? Object.values(result.fields)[0] ?? "No se pudo quitar este gasto.");
        return;
      }
      await client.invalidateQueries({ queryKey: ["expenses"] });
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }

  return (
    <View testID="to-send" style={[styles.card, { backgroundColor: Platform.OS === "android" ? theme.container : theme.card, borderRadius: radius.card }]}>
      <View style={styles.cardHead}>
        <Text accessibilityRole="header" style={[styles.cardTitle, { color: theme.ink }]}>Por enviar</Text>
        <Text style={[styles.cardAside, { color: theme.ink3 }]}>También en el portal web</Text>
      </View>
      {queued.map((row, index) => (
        <Animated.View key={row.key} entering={entering.row(index)}>
          <PendingRow
            category={row.category}
            line={row.line}
            amount={row.amount}
            receipt={row.receipt}
            phase={row.phase}
            first={index === 0}
            onCorrect={row.kept ? () => {
              router.push({ pathname: "/expenses/capture", params: { edit: row.key } });
            } : null}
            onRemove={row.kept ? () => {
              setRemoving({ on: "phone", id: row.key, category: row.category, amount: row.amount });
            } : null}
          />
        </Animated.View>
      ))}
      {saved.map((draft, index) => (
        <Animated.View key={draft.id} entering={entering.row(queued.length + index)}>
          <PendingRow
            category={draft.category}
            line={rowLine(draft.spentOn, draft.receipt, expenses.today, "list")}
            amount={draft.amount}
            receipt={draft.receipt}
            first={queued.length + index === 0}
            onAdd={adding ? () => {
              router.push({ pathname: "/expenses/capture", params: { attach: draft.id } });
            } : null}
            onCorrect={() => {
              router.push({ pathname: "/expenses/pending", params: { id: draft.id } });
            }}
            onRemove={removable ? () => {
              setRemoving({ on: "server", id: draft.id, category: draft.category, amount: draft.amount });
            } : null}
          />
        </Animated.View>
      ))}
      {notice === null ? null : <Note kind="warn">{notice}</Note>}
      <View style={[styles.cardFoot, { borderTopColor: theme.separator }]}>
        <View style={styles.sum}>
          <Text style={[styles.count, { color: theme.ink2 }]}>{pendingFooter(saved.length, expenses.pending.missingReceipts)}</Text>
          <Animated.Text key={expenses.pending.total} entering={entering.change()} style={[styles.total, { color: theme.ink }]}>{money(expenses.pending.total)}</Animated.Text>
        </View>
        <Button kind="secondary" small title="Pedir reembolso" disabled={!sendable} onPress={() => {
          router.push("/expenses/send");
        }} />
      </View>
      {removing === null ? null : (
        <RemoveDialog category={removing.category} amount={removing.amount} body={removing.on === "phone" ? REMOVE_WORDS.phone : REMOVE_WORDS.pending} onRemove={() => void remove(removing)} onKeep={() => {
          setRemoving(null);
        }} />
      )}
    </View>
  );
}

/** What the row of a sent request says under its reason: a reimbursement by its days (D13); an advance as before. */
function sentWords(row: ExpenseRow, today: string): { line: string; state: string } {
  if (row.kind === "reimbursement") return { line: sentLine(row, today), state: statusWords(row) };
  return { line: rowSubtitle(row), state: row.statusLabel };
}

/** A request sent: its reason, its amount and days, a rejected receipt in amber, and its state; it opens the request. */
function SentRow({ row, line, state, fix, first }: { row: ExpenseRow; line: string; state: string; fix: boolean; first: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.reason}, ${line}${fix ? `, ${FIX_LINE}` : ""}, ${state}`}
      android_ripple={{ color: theme.separator }}
      onPress={() => {
        router.push({ pathname: "/expenses/[id]", params: { id: row.id } });
      }}
    >
      <View style={[styles.sent, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}>
        <View style={styles.sentWords}>
          <Text style={[styles.sentTitle, { color: theme.foreground }]}>{row.reason}</Text>
          <Text style={[styles.sentLine, { color: theme.mutedForeground }]}>{line}</Text>
          {fix ? <Text style={[styles.sentLine, { color: theme.warn }]}>{FIX_LINE}</Text> : null}
        </View>
        <View style={styles.trailing}>
          <Badge label={state} tone={EXPENSE_STATUS_TONE[row.status] ?? "muted"} />
          <Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />
        </View>
      </View>
    </Pressable>
  );
}

function Sent({ expenses, onPage }: { expenses: Expenses; onPage: (page: number) => void }) {
  const theme = useTheme();
  const entering = useEntering();
  const { data, page, lastPage } = expenses.requests;
  const fixes = new Set(expenses.attention.filter((item) => item.kind === "fix").map((item) => item.id));
  return (
    <View style={styles.requests}>
      <ListGroup title="Enviados">
        {data.length === 0 ? <Text style={[styles.empty, { color: theme.ink2 }]}>Aún no tiene solicitudes de gastos.</Text> : null}
        {data.map((row, index) => {
          const { line, state } = sentWords(row, expenses.today);
          return (
            <Animated.View key={row.id} entering={entering.row(index)}>
              <SentRow row={row} line={line} state={state} fix={fixes.has(row.id)} first={index === 0} />
            </Animated.View>
          );
        })}
      </ListGroup>
      {page > 1 ? <Button kind="plain" title="Ver más recientes" onPress={() => {
        onPage(page - 1);
      }} /> : null}
      {page < lastPage ? <Button kind="plain" title="Ver más antiguas" onPress={() => {
        onPage(page + 1);
      }} /> : null}
    </View>
  );
}

/**
 * «Mis gastos» (GV2Lista, GV2Pasos): on top each advance being proven, then what is left to ask for, in one card with its total;
 * under it what was sent, with its state, and «Pedir anticipo» at the end; the thumb's button opens the camera. With Gastos off
 * in the center an expense still goes to an advance being proven. The team's requests stay on the web portal.
 */
export default function ExpensesScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const session = useSession((state) => state.session);
  const [page, setPage] = useState(1);
  const [dock, setDock] = useState(0);
  const { data, error, refetch } = useExpenses(session, page);
  const back = () => {
    router.back();
  };

  if (session === null || data === undefined) {
    return (
      <LoadState
        error={error}
        onRetry={() => void refetch()}
        onBack={back}
        absent={{ title: "Gastos ya no está disponible", detail: "Su empresa ya no ofrece Gastos en la app. Si cree que es un error, avise a Recursos Humanos." }}
      />
    );
  }
  const adding = (data.canAsk && !data.frozen) || data.openAdvances.length > 0;
  return (
    <View style={styles.page}>
      <Screen title="Mis gastos" onBack={back} onRefresh={refetch}>
        {data.offline ? <Note kind="info">{QUEUE_WORDS.offline}</Note> : null}
        {data.frozen ? <Note kind="info">{`${QUEUE_WORDS.frozen}. Aquí sigue viendo lo que ya pidió.`}</Note> : null}
        {data.canAsk ? null : <Note kind="info">Pedir un reembolso nuevo no está disponible en su centro de trabajo. Aquí sigue viendo lo que ya pidió.</Note>}
        {data.openAdvances.map((advance) => <AdvanceCard key={advance.id} advance={advance} today={data.today} />)}
        <ToSend session={session} expenses={data} />
        <Sent expenses={data} onPage={setPage} />
        {data.canAskAdvance && !data.offline ? (
          <ListGroup>
            <ListRow first title="Pedir anticipo" subtitle="Dinero antes de gastar" trailing={<Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />} onPress={() => {
              router.push("/expenses/advance");
            }} />
          </ListGroup>
        ) : null}
        {data.teamPending > 0 ? <Text style={[styles.portal, { color: theme.ink2 }]}>Lo que aprueba de su equipo sigue en el portal web.</Text> : null}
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
              router.push("/expenses/capture");
            }}
            menu={[
              { label: "Elegir de Fotos", icon: ICONS.camera, onPress: () => {
                router.push({ pathname: "/expenses/capture", params: { from: "photos" } });
              } },
              { label: "Subir factura XML", icon: ICONS.document, onPress: () => {
                router.push({ pathname: "/expenses/capture", params: { from: "xml" } });
              } },
            ]}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  dock: { position: "absolute", left: Platform.OS === "android" ? 16 : 20, right: Platform.OS === "android" ? 16 : 20 },
  card: { paddingHorizontal: spacing.md, paddingTop: 14, overflow: "hidden" },
  cardHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.sm, paddingBottom: 4 },
  cardTitle: { fontSize: 20, lineHeight: 25, fontWeight: "700" },
  cardAside: { fontSize: 13, lineHeight: 18 },
  cardFoot: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
  sum: { flex: 1, gap: 2 },
  count: { fontSize: 14, lineHeight: 19 },
  total: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, fontVariant: ["tabular-nums"] },
  requests: { gap: spacing.sm },
  trailing: { flexDirection: "row", alignItems: "center", gap: 6 },
  sent: { minHeight: MIN_TOUCH_TARGET + 12, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: spacing.md, paddingVertical: 10 },
  sentWords: { flex: 1, gap: 2 },
  sentTitle: { fontSize: 17, fontWeight: "400" },
  sentLine: { fontSize: 14, fontWeight: "400" },
  empty: { fontSize: 16, lineHeight: 22, textAlign: "center", marginVertical: spacing.lg, paddingHorizontal: spacing.md },
  portal: { fontSize: 14, lineHeight: 19, marginHorizontal: spacing.md },
  advance: { paddingBottom: 14, gap: 6 },
  advanceHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  advanceTitle: { flex: 1, fontSize: 17, lineHeight: 22, fontWeight: "600" },
  advanceLeft: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.sm },
});
