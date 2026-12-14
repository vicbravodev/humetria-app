import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { CategoryQuestion, chosenDay, DayQuestion, dayChoiceOf, type DayChoice } from "./expense-questions";
import { useExpenses } from "../../hooks/use-expenses";
import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { Button } from "../../lib/components/Button";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { RadioPills } from "../../lib/components/RadioPills";
import { Sheet } from "../../lib/components/Sheet";
import { TextField } from "../../lib/components/TextField";
import { errorMessage } from "../../lib/error-messages";
import { movePending, updatePending, type PendingChanges } from "../../lib/expense-drafts";
import { plainAmount } from "../../lib/expense-form";
import { money, receiptWords } from "../../lib/expense-words";
import type { Draft, Expenses, OpenAdvance } from "../../lib/expenses";
import { confirmLocally } from "../../lib/proof";
import { spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

const FROZEN = "Gastos está apagado en su centro: este gasto queda como está hasta que lo vuelvan a prender.";
const OFFLINE = "Para corregir este gasto hace falta señal. Inténtelo cuando vuelva.";
const ABSENT = { title: "Gastos ya no está disponible", detail: "Su empresa ya no ofrece Gastos en la app. Si cree que es un error, avise a Recursos Humanos." };

/** What the server refused: under the question it names, and the rest under the questions. */
interface Refusals {
  amount: string | undefined;
  category: string | undefined;
  spentOn: string | undefined;
  rest: string[];
}

const NONE: Refusals = { amount: undefined, category: undefined, spentOn: undefined, rest: [] };

function refusalsOf(fields: Record<string, string>): Refusals {
  const { amount, category_id: category, spent_on: spentOn, ...others } = fields;
  return { amount, category, spentOn, rest: Object.values(others) };
}

/** What proves it: «Factura XML · HOTEL DE PRUEBA», «Foto del ticket», or «Falta comprobante». */
function receiptLine(draft: Draft): string {
  if (draft.invoice !== null) return draft.invoice.issuer === null ? "Factura XML" : `Factura XML · ${draft.invoice.issuer}`;
  return receiptWords(draft.receipt, "list") ?? "Falta comprobante";
}

/** «Comprobante»: what proves it, and the camera to change it (or to add the one it waits for). */
function ReceiptQuestion({ draft, disabled }: { draft: Draft; disabled: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: theme.ink2 }]}>Comprobante</Text>
      <Text style={[styles.value, { color: draft.receipt === null ? theme.warn : theme.ink }]}>{receiptLine(draft)}</Text>
      <Button kind="secondary" title={draft.receipt === null ? "Agregar comprobante" : "Cambiar comprobante"} disabled={disabled} onPress={() => {
        router.push({ pathname: "/expenses/capture", params: { attach: draft.id } });
      }} />
    </View>
  );
}

/**
 * «Pasar al anticipo»: only with an advance being proven; with several, which one (the first chosen). The server takes a
 * recent proof: the face every time (`withFreshProof`).
 */
function MoveQuestion({ advances, disabled, onMove }: { advances: readonly OpenAdvance[]; disabled: boolean; onMove: (advance: OpenAdvance) => void }) {
  const theme = useTheme();
  const [chosen, setChosen] = useState(advances[0]?.id ?? null);
  const advance = advances.find((open) => open.id === chosen) ?? null;
  if (advance === null) return null;
  return (
    <View style={styles.group}>
      {advances.length > 1 ? <Text style={[styles.label, { color: theme.ink2 }]}>¿A qué anticipo?</Text> : null}
      {advances.length > 1 ? <RadioPills options={advances.map((open) => ({ value: open.id, label: open.reason }))} value={chosen} onChange={setChosen} /> : null}
      <Text style={[styles.help, { color: theme.ink2 }]}>{`Anticipo «${advance.reason}» · le quedan ${money(advance.left)}`}</Text>
      <Button kind="secondary" title="Pasar al anticipo" disabled={disabled} onPress={() => {
        onMove(advance);
      }} />
    </View>
  );
}

interface PendingSheetProps {
  session: WorkerSession;
  expenses: Expenses & { offline: boolean };
  draft: Draft;
  onClose: () => void;
  /** The server took the change: the list is read again. */
  onSaved: () => void;
}

/**
 * «Un gasto» of «Por enviar»: the questions of «Nuevo gasto» with what it has, and what proves it («Cambiar comprobante»
 * opens the camera; the face is asked there). «Guardar cambios» asks for the face on the
 * phone and sends only what changed (§3.3); with nothing changed it closes. «Pasar al anticipo» moves it to an advance being
 * proven (§3.8). With Gastos off in the center, or without signal, nothing changes.
 */
export function PendingSheet({ session, expenses, draft, onClose, onSaved }: PendingSheetProps) {
  const setSession = useSession((state) => state.setSession);
  const [amount, setAmount] = useState(draft.amount);
  const [categoryId, setCategoryId] = useState(draft.categoryId);
  const [day, setDay] = useState<DayChoice>(() => dayChoiceOf(draft.spentOn, expenses.today));
  const [other, setOther] = useState(() => (dayChoiceOf(draft.spentOn, expenses.today) === "other" ? draft.spentOn : expenses.today));
  const [refused, setRefused] = useState<Refusals>(NONE);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = expenses.frozen || expenses.offline;
  const spentOn = chosenDay(day, other, expenses.today);

  function clear(field: "amount" | "category" | "spentOn") {
    setRefused((current) => ({ ...current, [field]: undefined }));
  }

  async function save() {
    const changes: PendingChanges = {};
    if ((plainAmount(amount) ?? amount) !== draft.amount) changes.amount = amount;
    if (categoryId !== null && categoryId !== draft.categoryId) changes.categoryId = categoryId;
    if (spentOn !== draft.spentOn) changes.spentOn = spentOn;
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      if (!(await confirmLocally("Confirme que es usted para corregir el gasto"))) return;
      const result = await updatePending(session, draft.id, changes);
      if (result.kind === "saved") {
        onSaved();
        return;
      }
      setRefused(refusalsOf(result.fields));
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function move(advance: OpenAdvance) {
    setBusy(true);
    setNotice(null);
    try {
      const result = await movePending(session, draft.id, { requestId: advance.id }, setSession);
      if (result.kind === "moved") {
        onSaved();
        return;
      }
      setNotice(result.fields["request_id"] ?? Object.values(result.fields)[0] ?? "No se pudo pasar al anticipo.");
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "cancelled")) setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Un gasto" onClose={onClose}>
      {expenses.frozen ? <Note kind="info">{FROZEN}</Note> : expenses.offline ? <Note kind="info">{OFFLINE}</Note> : null}
      <TextField label="¿Cuánto pagó?" decimal value={amount} error={refused.amount} onChange={(typed) => {
        setAmount(typed);
        clear("amount");
      }} />
      <CategoryQuestion categories={expenses.categories} value={categoryId} suggested={false} error={refused.category} onChange={(chosen) => {
        setCategoryId(chosen);
        clear("category");
      }} />
      <DayQuestion today={expenses.today} choice={day} other={other} error={refused.spentOn} onChoice={(next) => {
        setDay(next);
        clear("spentOn");
      }} onOther={(picked) => {
        setOther(picked);
        clear("spentOn");
      }} />
      <ReceiptQuestion draft={draft} disabled={locked} />
      {refused.rest.map((message) => <Note key={message} kind="warn">{message}</Note>)}
      {notice === null ? null : <Note kind="warn">{notice}</Note>}
      <View style={styles.actions}>
        <Button title="Guardar cambios" disabled={busy || locked} onPress={() => void save()} />
      </View>
      {expenses.openAdvances.length === 0 ? null : <MoveQuestion advances={expenses.openAdvances} disabled={busy || locked} onMove={(advance) => void move(advance)} />}
    </Sheet>
  );
}

/** `expenses/pending?id=`: one expense of «Por enviar», to correct it. */
export default function PendingScreen() {
  const { id } = useLocalSearchParams();
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useExpenses(session, 1);
  const client = useQueryClient();
  const back = () => {
    router.back();
  };

  if (session === null || data === undefined) {
    return <LoadState error={error} onRetry={() => void refetch()} onBack={back} absent={ABSENT} />;
  }
  const draft = data.pending.data.find((each) => each.id === id);
  if (draft === undefined) {
    return (
      <Sheet title="Un gasto" onClose={back}>
        <Note kind="info">Este gasto ya no está en «Por enviar».</Note>
      </Sheet>
    );
  }
  return (
    <PendingSheet session={session} expenses={data} draft={draft} onClose={back} onSaved={() => {
      void client.invalidateQueries({ queryKey: ["expenses"] });
      back();
    }} />
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing.sm },
  group: { gap: spacing.sm },
  label: { fontSize: 13, fontWeight: "500", marginHorizontal: spacing.md },
  value: { fontSize: 17, lineHeight: 22, marginHorizontal: spacing.md },
  help: { fontSize: 13, lineHeight: 18, marginHorizontal: spacing.md },
});
