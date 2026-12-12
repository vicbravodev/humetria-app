import { DatePicker, Host as SwiftHost } from "@expo/ui/swift-ui";
import { datePickerStyle, environment, labelsHidden } from "@expo/ui/swift-ui/modifiers";
import { DatePickerDialog, Host as ComposeHost } from "@expo/ui/jetpack-compose";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useExpenses } from "../../hooks/use-expenses";
import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { Button } from "../../lib/components/Button";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { RadioPills } from "../../lib/components/RadioPills";
import { Sheet } from "../../lib/components/Sheet";
import { TextField } from "../../lib/components/TextField";
import { dateOf, dayOf, utcDayOf } from "../../lib/calendar";
import { errorMessage } from "../../lib/error-messages";
import { askAdvance } from "../../lib/expense-advances";
import { overrunBy, pesos, toCents } from "../../lib/expense-form";
import { money, overrunLine, shortDay } from "../../lib/expense-words";
import type { Expenses } from "../../lib/expenses";
import { spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

const REASON_MIN = 5;
const REASON_MAX = 1000;
const NO_PROJECT = "none";
const OVERRUN = "Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó.";
const NO_CATEGORY = "Elija la categoría de este concepto.";
const NO_AMOUNT = "Escriba un monto mayor a cero, en pesos, como 1500.50.";

/** A concept of what the person estimates, as the sheet holds it: `key` keeps its errors when another one is taken off. */
interface Concept {
  key: number;
  categoryId: string | null;
  amount: string;
  why: string;
}

type ConceptField = "category" | "amount" | "why";
type ConceptErrors = Partial<Record<ConceptField, string | undefined>>;

interface Shown {
  reason?: string | undefined;
  days?: string | undefined;
  /** By the concept's key. */
  concepts: Record<number, ConceptErrors>;
  /** What is about the whole request: an advance still open, too many concepts. */
  general: string[];
}

const NOTHING_SHOWN: Shown = { concepts: {}, general: [] };

/** «lines.1.category_id» → the concept's field; the rest of the server's fields by what they are about. */
const SERVER_FIELDS: Record<string, ConceptField> = { category_id: "category", amount: "amount", overrun_reason: "why" };

function cents(amount: string): number {
  const value = toCents(amount);
  return value === null || value < 0 ? 0 : value;
}

function proofDaysLine(days: number): string {
  return `Tendrá ${days === 1 ? "1 día hábil" : `${String(days)} días hábiles`} después del último día para comprobarlo.`;
}

/** One end of «¿Qué días?»: the phone's own date picker, never before `from`. */
function DayField({ testID, label, day, from, today, onPick }: { testID: string; label: string; day: string; from: string; today: string; onPick: (day: string) => void }) {
  const theme = useTheme();
  const [dialog, setDialog] = useState(false);
  return (
    <View testID={testID} style={styles.dayField}>
      <Text style={[styles.dayLabel, { color: theme.ink2 }]}>{label}</Text>
      {Platform.OS === "android" ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${shortDay(day, today)}`} style={[styles.dayButton, { backgroundColor: theme.fill }]} onPress={() => {
            setDialog(true);
          }}>
            <Text style={[styles.dayText, { color: theme.ink }]}>{shortDay(day, today)}</Text>
          </Pressable>
          {dialog ? (
            <ComposeHost>
              <DatePickerDialog
                initialDate={dateOf(day).toISOString()}
                selectableDates={{ start: dateOf(from) }}
                color={theme.acc}
                confirmButtonLabel="Aceptar"
                dismissButtonLabel="Cancelar"
                onDateSelected={(date) => {
                  setDialog(false);
                  onPick(utcDayOf(date));
                }}
                onDismissRequest={() => {
                  setDialog(false);
                }}
              />
            </ComposeHost>
          ) : null}
        </>
      ) : (
        <SwiftHost matchContents>
          <DatePicker
            modifiers={[datePickerStyle("compact"), labelsHidden(), environment("locale", "es_MX")]}
            displayedComponents={["date"]}
            range={{ start: dateOf(from) }}
            selection={dateOf(day)}
            onDateChange={(date) => {
              onPick(dayOf(date));
            }}
          />
        </SwiftHost>
      )}
    </View>
  );
}

interface AdvanceRequestSheetProps {
  session: WorkerSession;
  expenses: Expenses & { offline: boolean };
  /** The server took it: its id, to open it in place of the sheet. */
  onAsked: (id: string) => void;
  onClose: () => void;
}

/**
 * «Pedir anticipo» (GV2Anticipo, the portal's fields, P12): what it is for, the project if any, which days from today on, and
 * how much is estimated by concept. A concept past its category's cap says why right there; the total goes on the button.
 */
export function AdvanceRequestSheet({ session, expenses, onAsked, onClose }: AdvanceRequestSheetProps) {
  const theme = useTheme();
  const setSession = useSession((state) => state.setSession);
  const today = expenses.today;
  const [reason, setReason] = useState("");
  const [projectId, setProjectId] = useState(NO_PROJECT);
  const [startsOn, setStartsOn] = useState(today);
  const [endsOn, setEndsOn] = useState(today);
  const [concepts, setConcepts] = useState<Concept[]>([{ key: 0, categoryId: null, amount: "", why: "" }]);
  const [nextKey, setNextKey] = useState(1);
  const [shown, setShown] = useState<Shown>(NOTHING_SHOWN);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const total = concepts.reduce((sum, concept) => sum + cents(concept.amount), 0);
  const full = concepts.length >= expenses.limits.maxLines;

  function excessOf(concept: Concept): string | null {
    return overrunBy({ amount: concept.amount, categoryId: concept.categoryId, proof: "none" }, expenses.caps, null);
  }

  function change(key: number, changes: Partial<Omit<Concept, "key">>, cleared: ConceptField) {
    setConcepts((current) => current.map((concept) => (concept.key === key ? { ...concept, ...changes } : concept)));
    setShown((current) => ({ ...current, concepts: { ...current.concepts, [key]: { ...current.concepts[key], [cleared]: undefined } } }));
  }

  function problems(): Shown {
    const found: Shown = { concepts: {}, general: [] };
    if (reason.trim().length < REASON_MIN) found.reason = `Escriba al menos ${String(REASON_MIN)} letras.`;
    for (const concept of concepts) {
      const errors: ConceptErrors = {};
      const amount = toCents(concept.amount);
      if (concept.categoryId === null) errors.category = NO_CATEGORY;
      if (amount === null || amount <= 0) errors.amount = NO_AMOUNT;
      else if (excessOf(concept) !== null && concept.why.trim() === "") errors.why = OVERRUN;
      if (Object.keys(errors).length > 0) found.concepts[concept.key] = errors;
    }
    return found;
  }

  async function ask() {
    const found = problems();
    if (found.reason !== undefined || Object.keys(found.concepts).length > 0) {
      setShown(found);
      return;
    }
    setBusy(true);
    setShown(NOTHING_SHOWN);
    setNotice(null);
    const sent = concepts.flatMap((concept) => (concept.categoryId === null ? [] : [{ key: concept.key, categoryId: concept.categoryId, amount: concept.amount, overrunReason: excessOf(concept) === null ? "" : concept.why }]));
    try {
      const result = await askAdvance(session, {
        reason,
        projectId: projectId === NO_PROJECT ? null : projectId,
        startsOn,
        endsOn,
        lines: sent.map(({ categoryId, amount, overrunReason }) => ({ categoryId, amount, overrunReason })),
      }, setSession);
      if (result.kind === "asked") {
        onAsked(result.id);
        return;
      }
      const refused: Shown = { concepts: {}, general: [] };
      for (const [field, message] of Object.entries(result.fields)) {
        const line = /^lines\.(\d+)\.(\w+)$/.exec(field);
        const concept = line === null ? undefined : sent[Number(line[1])];
        const which = line === null ? undefined : SERVER_FIELDS[line[2] ?? ""];
        if (concept !== undefined && which !== undefined) refused.concepts[concept.key] = { ...refused.concepts[concept.key], [which]: message };
        else if (field === "reason") refused.reason = message;
        else if (field === "starts_on" || field === "ends_on") refused.days = message;
        else refused.general.push(message);
      }
      setShown(refused);
    } catch (error) {
      if (error instanceof ApiError && error.code === "cancelled") return;
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Pedir anticipo" onClose={onClose}>
      <TextField label="¿Para qué es?" value={reason} multiline maxLength={REASON_MAX} error={shown.reason} onChange={(text) => {
        setReason(text);
        setShown((current) => ({ ...current, reason: undefined }));
      }} />
      {expenses.projects.length === 0 ? null : (
        <View style={styles.group}>
          <Text style={[styles.label, { color: theme.ink2 }]}>Proyecto o cliente · opcional</Text>
          <RadioPills options={[{ value: NO_PROJECT, label: "Ninguno" }, ...expenses.projects.map((project) => ({ value: project.id, label: project.name }))]} value={projectId} onChange={setProjectId} />
        </View>
      )}
      <View style={styles.group}>
        <Text style={[styles.label, { color: theme.ink2 }]}>¿Qué días?</Text>
        <View style={styles.days}>
          <DayField testID="starts-on" label="Del" day={startsOn} from={today} today={today} onPick={(day) => {
            setStartsOn(day);
            if (endsOn < day) setEndsOn(day);
            setShown((current) => ({ ...current, days: undefined }));
          }} />
          <DayField testID="ends-on" label="al" day={endsOn} from={startsOn} today={today} onPick={(day) => {
            setEndsOn(day < startsOn ? startsOn : day);
            setShown((current) => ({ ...current, days: undefined }));
          }} />
        </View>
        {shown.days === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{shown.days}</Text>}
        <Text style={[styles.help, { color: theme.ink2 }]}>{proofDaysLine(expenses.proofBusinessDays)}</Text>
      </View>
      <View style={styles.group}>
        <Text accessibilityRole="header" style={[styles.label, { color: theme.ink2 }]}>Cuánto estima</Text>
        {concepts.map((concept, index) => {
          const errors = shown.concepts[concept.key] ?? {};
          const excess = excessOf(concept);
          return (
            <View key={concept.key} testID={`concept-${String(index)}`} style={[styles.concept, { backgroundColor: theme.fill }]}>
              <RadioPills options={expenses.categories.map((category) => ({ value: category.id, label: category.name }))} value={concept.categoryId} onChange={(chosen) => {
                change(concept.key, { categoryId: chosen }, "category");
              }} />
              {errors.category === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{errors.category}</Text>}
              <TextField label="Monto" decimal value={concept.amount} error={errors.amount} onChange={(typed) => {
                change(concept.key, { amount: typed }, "amount");
              }} />
              {excess === null ? null : (
                <>
                  <Text style={[styles.help, { color: theme.warn }]}>{overrunLine(excess)}</Text>
                  <TextField label="¿Por qué se pasó?" value={concept.why} multiline maxLength={REASON_MAX} error={errors.why} onChange={(text) => {
                    change(concept.key, { why: text }, "why");
                  }} />
                </>
              )}
              {excess === null && errors.why !== undefined ? <Text style={[styles.error, { color: theme.danger }]}>{errors.why}</Text> : null}
              {concepts.length > 1 ? (
                <Button kind="plain" small danger title="Quitar" accessibilityLabel={`Quitar el concepto ${String(index + 1)}`} onPress={() => {
                  setConcepts((current) => current.filter((kept) => kept.key !== concept.key));
                }} />
              ) : null}
            </View>
          );
        })}
        <Button kind="plain" title="＋ Agregar concepto" disabled={full} onPress={() => {
          setConcepts((current) => [...current, { key: nextKey, categoryId: null, amount: "", why: "" }]);
          setNextKey((key) => key + 1);
        }} />
        {full ? <Text style={[styles.help, { color: theme.ink2 }]}>{`Una solicitud lleva a lo más ${String(expenses.limits.maxLines)} conceptos.`}</Text> : null}
        <View style={styles.total}>
          <Text style={[styles.totalLabel, { color: theme.ink }]}>Total</Text>
          <Text style={[styles.totalValue, { color: theme.ink }]}>{money(pesos(total))}</Text>
        </View>
      </View>
      {shown.general.map((message) => <Note key={message} kind="warn">{message}</Note>)}
      {notice === null ? null : <Note kind="warn">{notice}</Note>}
      <Button title={`Pedir anticipo de ${money(pesos(total))}`} disabled={busy} onPress={() => void ask()} />
    </Sheet>
  );
}

/** `expenses/advance`: the sheet, then the advance just asked for, in its place. */
export default function AdvanceRequestScreen() {
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useExpenses(session, 1);
  const client = useQueryClient();
  const back = () => {
    router.back();
  };

  if (session === null || data === undefined) {
    return <LoadState error={error} onRetry={() => void refetch()} onBack={back} absent={{ title: "Gastos ya no está disponible", detail: "Su empresa ya no ofrece Gastos en la app. Si cree que es un error, avise a Recursos Humanos." }} />;
  }
  return (
    <AdvanceRequestSheet session={session} expenses={data} onClose={back} onAsked={(id) => {
      void client.invalidateQueries({ queryKey: ["expenses"] });
      router.replace({ pathname: "/expenses/[id]", params: { id } });
    }} />
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  label: { fontSize: 13, fontWeight: "500", marginHorizontal: spacing.md },
  help: { fontSize: 13, lineHeight: 18, marginHorizontal: spacing.md },
  error: { fontSize: 14, fontWeight: "400", marginHorizontal: spacing.md },
  days: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginHorizontal: spacing.md },
  dayField: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  dayLabel: { fontSize: 15 },
  dayButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: 10 },
  dayText: { fontSize: 17 },
  concept: { gap: spacing.sm, padding: spacing.md, borderRadius: 16 },
  total: { flexDirection: "row", justifyContent: "space-between", marginHorizontal: spacing.md },
  totalLabel: { fontSize: 17, fontWeight: "600" },
  totalValue: { fontSize: 17, fontWeight: "600", fontVariant: ["tabular-nums"] },
});
