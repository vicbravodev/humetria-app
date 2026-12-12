import { DatePicker, Host as SwiftHost } from "@expo/ui/swift-ui";
import { datePickerStyle, environment, labelsHidden } from "@expo/ui/swift-ui/modifiers";
import { DatePickerDialog, Host as ComposeHost } from "@expo/ui/jetpack-compose";
import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { keepExpense, useExpenseQueue } from "../../hooks/use-expense-queue";
import { Button } from "../../lib/components/Button";
import { Note } from "../../lib/components/Note";
import { RadioPills } from "../../lib/components/RadioPills";
import { Sheet } from "../../lib/components/Sheet";
import { TextField } from "../../lib/components/TextField";
import { addDays } from "../../lib/calendar";
import { errorMessage } from "../../lib/error-messages";
import { captureProblems, overrunBy, plainAmount, type CaptureErrors } from "../../lib/expense-form";
import { policyNotice, shortDay } from "../../lib/expense-words";
import type { Expenses, PickedReceipt } from "../../lib/expenses";
import { pendingLimit } from "../../lib/expenses-offline/store";
import { confirmLocally } from "../../lib/proof";
import { spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

type DayChoice = "today" | "yesterday" | "other";

interface CaptureSheetProps {
  session: WorkerSession;
  expenses: Expenses;
  /** The photo or the PDF of the ticket; null to keep it without receipt. */
  receipt: PickedReceipt | null;
  /** The XML of an invoice. */
  invoice: PickedReceipt | null;
  /** Under «Foto del ticket»: «Tomada hoy a las 14:32». */
  receiptNote: string | null;
  /** «Agregar» or «Cambiar»: back to the camera; the sheet keeps what was written. */
  onAddReceipt: () => void;
  onClose: () => void;
  /** Kept on the phone («Por subir»): the sheet closes. */
  onSaved: () => void;
}

/** «2026-10-27» at noon where the phone is: the date picker's day, never moved by the time zone. */
function dateOf(day: string): Date {
  const [year = 1970, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, date, 12);
}

function dayOf(date: Date): string {
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** «¿Qué día?»: Hoy · Ayer · Otro día, and the phone's own date picker for the other day, never after today. */
function DayQuestion({ today, choice, other, error, onChoice, onOther }: { today: string; choice: DayChoice; other: string; error: string | undefined; onChoice: (choice: DayChoice) => void; onOther: (day: string) => void }) {
  const theme = useTheme();
  const android = Platform.OS === "android";
  const [dialog, setDialog] = useState(false);
  const otherLabel = android && choice === "other" ? shortDay(other, today) : "Otro día";
  return (
    <View style={styles.question}>
      <Text style={[styles.label, { color: theme.ink2 }]}>¿Qué día?</Text>
      <RadioPills<DayChoice>
        options={[{ value: "today", label: "Hoy" }, { value: "yesterday", label: "Ayer" }, { value: "other", label: otherLabel }]}
        value={choice}
        onChange={(next) => {
          onChoice(next);
          if (next === "other" && android) setDialog(true);
        }}
      />
      {choice === "other" && !android ? (
        <SwiftHost matchContents>
          <DatePicker
            modifiers={[datePickerStyle("compact"), labelsHidden(), environment("locale", "es_MX")]}
            displayedComponents={["date"]}
            range={{ end: dateOf(today) }}
            selection={dateOf(other)}
            onDateChange={(date) => {
              onOther(dayOf(date));
            }}
          />
        </SwiftHost>
      ) : null}
      {dialog ? (
        <ComposeHost>
          <DatePickerDialog
            initialDate={dateOf(other).toISOString()}
            selectableDates={{ end: dateOf(today) }}
            color={theme.acc}
            confirmButtonLabel="Aceptar"
            dismissButtonLabel="Cancelar"
            onDateSelected={(date) => {
              setDialog(false);
              onOther(dayOf(date));
            }}
            onDismissRequest={() => {
              setDialog(false);
            }}
          />
        </ComposeHost>
      ) : null}
      {error === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>}
    </View>
  );
}

/** What the sheet keeps of the receipt: the photo or the PDF of the ticket, or none yet. */
function ReceiptHead({ receipt, note, onAdd }: { receipt: PickedReceipt | null; note: string | null; onAdd: () => void }) {
  const theme = useTheme();
  const title = receipt === null ? "Sin comprobante" : receipt.kind === "pdf" ? "PDF del ticket" : "Foto del ticket";
  const line = receipt === null ? "Agréguelo cuando lo tenga. Para pedir el reembolso, hace falta." : note;
  return (
    <View style={[styles.head, { backgroundColor: receipt === null ? theme.warnBg : theme.fill }]}>
      <View style={styles.headWords}>
        <Text style={[styles.headTitle, { color: receipt === null ? theme.warn : theme.ink }]}>{title}</Text>
        {line === null ? null : <Text style={[styles.headLine, { color: receipt === null ? theme.warn : theme.ink2 }]}>{line}</Text>}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={receipt === null ? "Agregar el comprobante" : "Cambiar el comprobante"} hitSlop={8} onPress={onAdd}>
        <Text style={[styles.headAction, { color: theme.acc }]}>{receipt === null ? "Agregar" : "Cambiar"}</Text>
      </Pressable>
    </View>
  );
}

/**
 * «Nuevo gasto» (GV2Captura): how much, what for and what day, under the receipt. The policy is said as soon as the amount
 * passes it, and why is asked later, when the reimbursement is asked. «Guardar gasto» asks for the face on the phone and keeps
 * it there («Por subir») under the id the sheet gave it when it opened; it goes up by itself.
 */
export function CaptureSheet({ session, expenses, receipt, invoice, receiptNote, onAddReceipt, onClose, onSaved }: CaptureSheetProps) {
  const theme = useTheme();
  const entries = useExpenseQueue((state) => state.entries);
  const [id] = useState(() => randomUUID().toLowerCase());
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [day, setDay] = useState<DayChoice>("today");
  const [other, setOther] = useState(expenses.today);
  const [shown, setShown] = useState<CaptureErrors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const spentOn = day === "today" ? expenses.today : day === "yesterday" ? addDays(expenses.today, -1) : other;
  const category = expenses.categories.find((known) => known.id === categoryId);
  const excess = overrunBy({ amount, categoryId, proof: invoice !== null ? "invoice" : receipt !== null ? "ticket" : "none" }, expenses.caps, expenses.noInvoice);
  const policy = excess === null
    ? null
    : policyNotice({ amount, excess, categoryCap: categoryId === null ? null : (expenses.caps[categoryId] ?? null), category: category?.name ?? "su categoría", perExpense: receipt !== null && invoice === null ? (expenses.noInvoice?.perExpense ?? null) : null });

  function clear(fields: readonly (keyof CaptureErrors)[]) {
    setShown((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !fields.some((cleared) => cleared === field))));
    setNotice(null);
  }

  async function save() {
    const problems = captureProblems({ amount, categoryId, spentOn, receipt, invoice, invoiceTotal: null }, { today: expenses.today, limits: expenses.limits });
    if (Object.keys(problems).length > 0) {
      setShown(problems);
      return;
    }
    const full = pendingLimit(expenses.pending.data.length, entries, expenses.limits.maxPending);
    if (full !== null) {
      setNotice(full);
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      if (!(await confirmLocally("Confirme que es usted para guardar el gasto"))) return;
      await keepExpense(session, {
        id,
        target: { kind: "pending" },
        fields: { amount: plainAmount(amount) ?? amount, categoryId, spentOn, description: "", overrunReason: "" },
        invoice: invoice === null ? null : { uri: invoice.uri, name: invoice.name },
        receipt: receipt === null || receipt.kind === "xml" ? null : { uri: receipt.uri, name: receipt.name, kind: receipt.kind },
      });
      onSaved();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const bare = receipt === null && invoice === null;
  return (
    <Sheet title="Nuevo gasto" onClose={onClose}>
      <ReceiptHead receipt={receipt} note={receiptNote} onAdd={onAddReceipt} />
      {shown.receipt === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{shown.receipt}</Text>}
      <TextField label="¿Cuánto pagó?" decimal value={amount} error={shown.amount} onChange={(typed) => {
        setAmount(typed);
        clear(["amount"]);
      }} />
      <View style={styles.question}>
        <Text style={[styles.label, { color: theme.ink2 }]}>¿De qué fue?</Text>
        <RadioPills options={expenses.categories.map((known) => ({ value: known.id, label: known.name }))} value={categoryId} onChange={(chosen) => {
          setCategoryId(chosen);
          clear(["category"]);
        }} />
        {shown.category === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{shown.category}</Text>}
      </View>
      <DayQuestion today={expenses.today} choice={day} other={other} error={shown.spentOn} onChoice={(next) => {
        setDay(next);
        clear(["spentOn"]);
      }} onOther={(picked) => {
        setOther(picked);
        clear(["spentOn"]);
      }} />
      {policy === null ? null : <Note kind="warn">{policy}</Note>}
      {bare ? <Note kind="info">Se guarda en «Por enviar» con «Falta comprobante». No entra en un reembolso hasta que le agregue la foto o la factura.</Note> : null}
      {notice === null ? null : <Note kind="warn">{notice}</Note>}
      <Button title={bare ? "Guardar sin comprobante" : "Guardar gasto"} disabled={busy} onPress={() => void save()} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  question: { gap: spacing.sm },
  label: { fontSize: 13, fontWeight: "500", marginHorizontal: spacing.md },
  error: { fontSize: 14, fontWeight: "400", marginHorizontal: spacing.md },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: 14, borderRadius: 16 },
  headWords: { flex: 1, gap: 2 },
  headTitle: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  headLine: { fontSize: 14, lineHeight: 19 },
  headAction: { fontSize: 17, fontWeight: "600" },
});
