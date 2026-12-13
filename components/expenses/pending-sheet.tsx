import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { CategoryQuestion, chosenDay, DayQuestion, dayChoiceOf, type DayChoice } from "./expense-questions";
import { useExpenses } from "../../hooks/use-expenses";
import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { Sheet } from "../../lib/components/Sheet";
import { TextField } from "../../lib/components/TextField";
import { errorMessage } from "../../lib/error-messages";
import { updatePending, type PendingChanges } from "../../lib/expense-drafts";
import { plainAmount } from "../../lib/expense-form";
import type { Draft, Expenses } from "../../lib/expenses";
import { confirmLocally } from "../../lib/proof";
import { spacing } from "../../lib/tokens";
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

interface PendingSheetProps {
  session: WorkerSession;
  expenses: Expenses & { offline: boolean };
  draft: Draft;
  onClose: () => void;
  /** The server took the change: the list is read again. */
  onSaved: () => void;
}

/**
 * «Un gasto» of «Por enviar»: the questions of «Nuevo gasto» with what it has. «Guardar cambios» asks for the face on the
 * phone and sends only what changed (§3.3); with nothing changed it closes. With Gastos off in the center, or without signal,
 * nothing changes.
 */
export function PendingSheet({ session, expenses, draft, onClose, onSaved }: PendingSheetProps) {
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
      {refused.rest.map((message) => <Note key={message} kind="warn">{message}</Note>)}
      {notice === null ? null : <Note kind="warn">{notice}</Note>}
      <View style={styles.actions}>
        <Button title="Guardar cambios" disabled={busy || locked} onPress={() => void save()} />
      </View>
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
});
