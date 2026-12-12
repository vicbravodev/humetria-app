import { DatePicker, Host as SwiftHost } from "@expo/ui/swift-ui";
import { datePickerStyle, environment, labelsHidden } from "@expo/ui/swift-ui/modifiers";
import { DatePickerDialog, Host as ComposeHost } from "@expo/ui/jetpack-compose";
import { randomUUID } from "expo-crypto";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { keepExpense, useExpenseQueue } from "../../hooks/use-expense-queue";
import { Button } from "../../lib/components/Button";
import { Note } from "../../lib/components/Note";
import { RadioPills } from "../../lib/components/RadioPills";
import { Sheet } from "../../lib/components/Sheet";
import { TextField } from "../../lib/components/TextField";
import { addDays } from "../../lib/calendar";
import { readInvoice, type ReadInvoice } from "../../lib/expense-drafts";
import { errorMessage } from "../../lib/error-messages";
import { captureProblems, overrunBy, plainAmount, type CaptureErrors } from "../../lib/expense-form";
import { money, policyNotice, shortDay } from "../../lib/expense-words";
import type { Expenses, PickedReceipt } from "../../lib/expenses";
import { pendingLimit } from "../../lib/expenses-offline/store";
import { confirmLocally } from "../../lib/proof";
import { spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

type DayChoice = "today" | "yesterday" | "other";

interface CaptureSheetProps {
  session: WorkerSession;
  /** «Para Alba del Bajío»: whom the invoice was made out to, as the server confirmed it. */
  company: string | null;
  /** The list as the server gave it, or its last copy when there is no signal (`offline`). */
  expenses: Expenses & { offline: boolean };
  /** The photo or the PDF of the ticket; null to keep it without receipt. */
  receipt: PickedReceipt | null;
  /** The XML of an invoice. */
  invoice: PickedReceipt | null;
  /** Under «Foto del ticket»: «Tomada hoy a las 14:32». */
  receiptNote: string | null;
  /** «Agregar» or «Cambiar»: back to the camera; the sheet keeps what was written. */
  onAddReceipt: () => void;
  /** «PDF de la factura · Agregar»: the invoice's PDF, if there is one, beside its XML. */
  onAddPdf: () => void;
  /** Why the file just picked for the sheet cannot go: it was not kept. */
  fileNote?: string | null;
  onClose: () => void;
  /** Kept on the phone («Por subir»): the sheet closes. */
  onSaved: () => void;
  /** The advance it was opened from («Agregar gasto» of an advance): it goes there, without asking. */
  advance?: string | null;
}

/** Where an expense goes: «Por enviar», or the id of an advance being proven. */
const TO_PENDING = "pending";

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

/** What the server said of the invoice: read, refused, or not read (no signal; it reads it when it goes up). */
type Read = { kind: "read"; invoice: ReadInvoice } | { kind: "refused"; message: string } | { kind: "unread" };

/** «Leído de su factura»: what the invoice says is not written again. */
function InvoiceCard({ invoice, company, today }: { invoice: ReadInvoice; company: string | null; today: string }) {
  const theme = useTheme();
  const rows = [
    { label: "Emisor", value: invoice.issuer },
    ...(invoice.forCompany && company !== null ? [{ label: "Para", value: company }] : []),
    { label: "Fecha", value: shortDay(invoice.issuedOn, today) },
    { label: "Total", value: money(invoice.total) },
  ];
  return (
    <View style={[styles.head, styles.card, { backgroundColor: theme.fill }]}>
      <Text style={[styles.headTitle, { color: theme.ink }]}>Leído de su factura</Text>
      {rows.map((row) => (
        <View key={row.label} style={styles.read}>
          <Text style={[styles.headLine, { color: theme.ink2 }]}>{row.label}</Text>
          <Text style={[styles.readValue, { color: theme.ink }]}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}

/** The XML while it is read, refused or waiting for signal; «Cambiar» goes back for another. */
function InvoiceHead({ line, refused, onChange }: { line: string; refused: boolean; onChange: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.head, { backgroundColor: refused ? theme.dangerBg : theme.fill }]}>
      <View style={styles.headWords}>
        <Text style={[styles.headTitle, { color: theme.ink }]}>Factura XML</Text>
        <Text style={[styles.headLine, { color: refused ? theme.danger : theme.ink2 }]}>{line}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Cambiar la factura" hitSlop={8} onPress={onChange}>
        <Text style={[styles.headAction, { color: theme.acc }]}>Cambiar</Text>
      </Pressable>
    </View>
  );
}

/** «PDF de la factura»: if there is one; it is not required. */
function PdfRow({ pdf, onAdd }: { pdf: PickedReceipt | null; onAdd: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.head, { backgroundColor: theme.fill }]}>
      <View style={styles.headWords}>
        <Text style={[styles.headTitle, { color: theme.ink }]}>PDF de la factura</Text>
        <Text style={[styles.headLine, { color: theme.ink2 }]}>{pdf === null ? "Si lo tiene. No es obligatorio." : pdf.name}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={pdf === null ? "Agregar el PDF de la factura" : "Cambiar el PDF de la factura"} hitSlop={8} onPress={onAdd}>
        <Text style={[styles.headAction, { color: theme.acc }]}>{pdf === null ? "Agregar" : "Cambiar"}</Text>
      </Pressable>
    </View>
  );
}

/** What the sheet keeps of the receipt: the photo or the PDF of the ticket, or none yet. */
function ReceiptHead({ receipt, note, advance, onAdd }: { receipt: PickedReceipt | null; note: string | null; advance: boolean; onAdd: () => void }) {
  const theme = useTheme();
  const title = receipt === null ? "Sin comprobante" : receipt.kind === "pdf" ? "PDF del ticket" : "Foto del ticket";
  const line = receipt === null ? `Agréguelo cuando lo tenga. ${advance ? "Para enviar la comprobación, hace falta." : "Para pedir el reembolso, hace falta."}` : note;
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
 * it there («Por subir») under the id the sheet gave it when it opened; it goes up by itself. With the invoice's XML and
 * signal, the server reads it first: the amount comes filled (it may go down, never up), the category suggested and the
 * day is the invoice's. Without signal it asks the amount and the day, and the server reads it when it goes up.
 */
export function CaptureSheet({ session, company, expenses, receipt, invoice, receiptNote, onAddReceipt, onAddPdf, fileNote = null, onClose, onSaved, advance = null }: CaptureSheetProps) {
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
  const [answer, setAnswer] = useState<{ uri: string; read: Read } | null>(null);
  const offline = expenses.offline;
  const advances = expenses.openAdvances;
  const [where, setWhere] = useState(() => advance ?? advances[0]?.id ?? TO_PENDING);
  const toAdvance = where !== TO_PENDING;
  const chosenAdvance = advances.find((open) => open.id === where) ?? null;
  // One advance is «Del anticipo»; two or more go by their reason. With Gastos off in the center only an advance takes it.
  const places = [
    ...advances.map((open) => ({ value: open.id, label: advances.length === 1 ? "Del anticipo" : open.reason })),
    ...(expenses.frozen ? [] : [{ value: TO_PENDING, label: "Para reembolso" }]),
  ];
  const asking = advance === null && places.length > 1;

  useEffect(() => {
    if (invoice === null || offline) return;
    let current = true;
    const uri = invoice.uri;
    readInvoice(session, invoice).then((result) => {
      if (!current) return;
      if (result.kind === "refused") {
        setAnswer({ uri, read: { kind: "refused", message: result.fields["invoice"] ?? Object.values(result.fields)[0] ?? "No se pudo leer la factura." } });
        return;
      }
      setAmount(result.invoice.total);
      if (result.invoice.categoryId !== null) setCategoryId(result.invoice.categoryId);
      setAnswer({ uri, read: { kind: "read", invoice: result.invoice } });
    }, () => {
      if (current) setAnswer({ uri, read: { kind: "unread" } });
    });
    return () => {
      current = false;
    };
  }, [invoice, offline, session]);

  const read: Read | "reading" | null = invoice === null ? null : offline ? { kind: "unread" } : answer?.uri === invoice.uri ? answer.read : "reading";
  const settled = read === null || read === "reading" ? null : read;
  const known = settled?.kind === "read" ? settled.invoice : null;
  const pdf = invoice !== null && receipt?.kind === "pdf" ? receipt : null;
  const spentOn = known !== null ? known.issuedOn : day === "today" ? expenses.today : day === "yesterday" ? addDays(expenses.today, -1) : other;
  const category = expenses.categories.find((known) => known.id === categoryId);
  // An advance is held to its category and to one ticket without invoice: what is left without invoice is the reimbursement's.
  const noInvoice = toAdvance && expenses.noInvoice !== null ? { ...expenses.noInvoice, left: null } : expenses.noInvoice;
  const excess = overrunBy({ amount, categoryId, proof: invoice !== null ? "invoice" : receipt !== null ? "ticket" : "none" }, expenses.caps, noInvoice);
  const policy = excess === null
    ? null
    : policyNotice({ amount, excess, categoryCap: categoryId === null ? null : (expenses.caps[categoryId] ?? null), category: category?.name ?? "su categoría", perExpense: receipt !== null && invoice === null ? (expenses.noInvoice?.perExpense ?? null) : null }, toAdvance ? "proof" : "reimbursement");

  function clear(fields: readonly (keyof CaptureErrors)[]) {
    setShown((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !fields.some((cleared) => cleared === field))));
    setNotice(null);
  }

  async function save() {
    if (read === "reading" || settled?.kind === "refused") return;
    const problems = captureProblems({ amount, categoryId, spentOn, receipt, invoice, invoiceTotal: known?.total ?? null }, { today: expenses.today, limits: expenses.limits });
    if (Object.keys(problems).length > 0) {
      setShown(problems);
      return;
    }
    const full = toAdvance ? null : pendingLimit(expenses.pending.data.length, entries, expenses.limits.maxPending);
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
        target: toAdvance ? { kind: "advance", requestId: where, paidWith: null } : { kind: "pending" },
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
      {invoice === null ? <ReceiptHead receipt={receipt} note={receiptNote} advance={toAdvance} onAdd={onAddReceipt} /> : null}
      {known !== null ? <InvoiceCard invoice={known} company={company} today={expenses.today} /> : null}
      {read === "reading" ? <InvoiceHead line="Leyendo su factura…" refused={false} onChange={onAddReceipt} /> : null}
      {settled?.kind === "unread" ? <InvoiceHead line="Sin señal: la leemos cuando se suba." refused={false} onChange={onAddReceipt} /> : null}
      {settled?.kind === "refused" ? <InvoiceHead line={settled.message} refused onChange={onAddReceipt} /> : null}
      {asking || chosenAdvance !== null ? (
        <View style={styles.question}>
          {asking ? <Text style={[styles.label, { color: theme.ink2 }]}>¿Es del anticipo o para reembolso?</Text> : null}
          {asking ? <RadioPills options={places} value={where} onChange={setWhere} /> : null}
          {chosenAdvance === null ? null : <Text style={[styles.help, styles.place, { color: theme.ink2 }]}>{`Anticipo «${chosenAdvance.reason}» · le quedan ${money(chosenAdvance.left)}`}</Text>}
        </View>
      ) : null}
      {shown.receipt === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{shown.receipt}</Text>}
      {shown.invoice === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{shown.invoice}</Text>}
      {read === "reading" || settled?.kind === "refused" ? null : (
        <>
          <TextField label={known === null ? "¿Cuánto pagó?" : "¿Cuánto pide?"} decimal value={amount} error={shown.amount} onChange={(typed) => {
            setAmount(typed);
            clear(["amount"]);
          }} />
          {known === null ? null : <Text style={[styles.help, { color: theme.ink2 }]}>Puede pedir menos que el total, no más.</Text>}
          <View style={styles.question}>
            <Text style={[styles.label, { color: theme.ink2 }]}>{known !== null && known.categoryId !== null && known.categoryId === categoryId ? "¿De qué fue? · sugerida por la factura" : "¿De qué fue?"}</Text>
            <RadioPills options={expenses.categories.map((option) => ({ value: option.id, label: option.name }))} value={categoryId} onChange={(chosen) => {
              setCategoryId(chosen);
              clear(["category"]);
            }} />
            {shown.category === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{shown.category}</Text>}
          </View>
          {known !== null ? null : (
            <DayQuestion today={expenses.today} choice={day} other={other} error={shown.spentOn} onChoice={(next) => {
              setDay(next);
              clear(["spentOn"]);
            }} onOther={(picked) => {
              setOther(picked);
              clear(["spentOn"]);
            }} />
          )}
          {invoice === null ? null : <PdfRow pdf={pdf} onAdd={onAddPdf} />}
          {fileNote === null ? null : <Text style={[styles.error, { color: theme.danger }]}>{fileNote}</Text>}
          {policy === null ? null : <Note kind="warn">{policy}</Note>}
        </>
      )}
      {bare ? (
        <Note kind="info">
          {toAdvance
            ? "Se guarda en el anticipo con «Falta comprobante». Para enviar la comprobación, hace falta la foto o la factura."
            : "Se guarda en «Por enviar» con «Falta comprobante». No entra en un reembolso hasta que le agregue la foto o la factura."}
        </Note>
      ) : null}
      {notice === null ? null : <Note kind="warn">{notice}</Note>}
      <Button title={toAdvance ? "Guardar en el anticipo" : bare ? "Guardar sin comprobante" : "Guardar gasto"} disabled={busy || read === "reading" || settled?.kind === "refused"} onPress={() => void save()} />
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
  card: { flexDirection: "column", alignItems: "stretch", gap: spacing.sm },
  read: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
  readValue: { flexShrink: 1, fontSize: 15, lineHeight: 20, fontWeight: "600", textAlign: "right" },
  help: { fontSize: 13, lineHeight: 18, marginHorizontal: spacing.md, marginTop: -10 },
  place: { marginTop: 0 },
});
