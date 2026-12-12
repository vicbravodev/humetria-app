import { router } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PendingRow, queuedRow } from "./pending-row";
import { useExpenseQueue } from "../../hooks/use-expense-queue";
import { useExpenses } from "../../hooks/use-expenses";
import { useSession } from "../../hooks/use-session";
import { Badge } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { Screen } from "../../lib/components/Screen";
import { ThumbButton } from "../../lib/components/ThumbButton";
import { attentionLine, EXPENSE_STATUS_TONE, money, pendingFooter, QUEUE_WORDS, rowLine, rowSubtitle, sentLine, statusWords } from "../../lib/expense-words";
import type { ExpenseRow, Expenses } from "../../lib/expenses";
import { enterFade, enterRow, REDUCED_FADE } from "../../lib/motion";
import { fonts, MIN_TOUCH_TARGET, radius, spacing, useTheme } from "../../lib/tokens";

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

/** What waits for the person about an advance (to prove it, to return…): named here, resolved on the web portal. */
function Attention({ expenses }: { expenses: Expenses }) {
  const theme = useTheme();
  const items = expenses.attention.filter((item) => item.kind !== "fix");
  if (items.length === 0) return null;
  return (
    <Note kind="warn">
      <View style={styles.attention}>
        <Text style={[styles.attentionTitle, { color: theme.warn }]}>Lo que espera de usted</Text>
        {items.map((item) => (
          <Text key={`${item.kind}-${item.id}`} style={[styles.attentionLine, { color: theme.warn }]}>{attentionLine(item)}</Text>
        ))}
        <Text style={[styles.attentionLine, { color: theme.warn }]}>Continúe en el portal web de Humetría.</Text>
      </View>
    </Note>
  );
}

/**
 * «Por enviar · También en el portal web» (GV2Lista): what waits on the phone first, then what the server keeps; under it how
 * many, how many without receipt, the server's total (never with the phone's) and «Pedir reembolso».
 */
function ToSend({ expenses }: { expenses: Expenses & { offline: boolean } }) {
  const theme = useTheme();
  const entering = useEntering();
  const entries = useExpenseQueue((state) => state.entries);
  const uploading = useExpenseQueue((state) => state.uploading);
  const queued = entries.filter((entry) => entry.target.kind === "pending").map((entry) => queuedRow(entry, expenses.categories, uploading, expenses.today));
  const saved = expenses.pending.data;
  if (queued.length === 0 && saved.length === 0) return null;
  const sendable = saved.some((draft) => draft.receipt !== null) && !expenses.frozen && !expenses.offline;
  const adding = !expenses.frozen;
  return (
    <View testID="to-send" style={[styles.card, { backgroundColor: Platform.OS === "android" ? theme.container : theme.card, borderRadius: radius.card }]}>
      <View style={styles.cardHead}>
        <Text accessibilityRole="header" style={[styles.cardTitle, { color: theme.ink }]}>Por enviar</Text>
        <Text style={[styles.cardAside, { color: theme.ink3 }]}>También en el portal web</Text>
      </View>
      {queued.map((row, index) => (
        <Animated.View key={row.key} entering={entering.row(index)}>
          <PendingRow category={row.category} line={row.line} amount={row.amount} receipt={row.receipt} phase={row.phase} first={index === 0} />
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
          />
        </Animated.View>
      ))}
      <View style={[styles.cardFoot, { borderTopColor: theme.separator }]}>
        <View style={styles.sum}>
          <Text style={[styles.count, { color: theme.ink2 }]}>{pendingFooter(saved.length, expenses.pending.missingReceipts)}</Text>
          <Animated.Text key={expenses.pending.total} entering={entering.change()} style={[styles.total, { color: theme.ink }]}>{money(expenses.pending.total)}</Animated.Text>
        </View>
        <Button kind="secondary" small title="Pedir reembolso" disabled={!sendable} onPress={() => {
          router.push("/expenses/send");
        }} />
      </View>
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
 * «Mis gastos» (GV2Lista): on top what is left to ask for, in one card with its total; under it what was sent, with its state;
 * and the thumb's button opens the camera. Advances, proving them and the team's requests stay on the web portal.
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
  const adding = data.canAsk && !data.frozen;
  return (
    <View style={styles.page}>
      <Screen title="Mis gastos" onBack={back} onRefresh={refetch}>
        {data.offline ? <Note kind="info">{QUEUE_WORDS.offline}</Note> : null}
        {data.frozen ? <Note kind="info">{`${QUEUE_WORDS.frozen}. Aquí sigue viendo lo que ya pidió.`}</Note> : null}
        {data.canAsk ? null : <Note kind="info">Pedir un reembolso nuevo no está disponible en su centro de trabajo. Aquí sigue viendo lo que ya pidió.</Note>}
        <Attention expenses={data} />
        <ToSend expenses={data} />
        <Sent expenses={data} onPage={setPage} />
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
  attention: { gap: 4 },
  attentionTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  attentionLine: { fontSize: 15, lineHeight: 20 },
});
