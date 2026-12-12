import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useExpenses } from "../../hooks/use-expenses";
import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { ReasonField } from "../../lib/components/ReasonField";
import { Sheet } from "../../lib/components/Sheet";
import { errorMessage } from "../../lib/error-messages";
import { draftProblems, hasProblems, plainAmount, refusalsFrom, seemsSent, toCents, type LineErrors } from "../../lib/expense-form";
import { money, receiptsWords } from "../../lib/expense-words";
import { submitReimbursement, type Expenses, type LineDraft } from "../../lib/expenses";
import { spacing, useTheme } from "../../lib/tokens";
import { dateSpan } from "../../lib/vacation-words";
import type { WorkerSession } from "../../types/worker";
import { LineSheet } from "./line-sheet";

/** The request's own fields, said under the reason and the project; the rest of what is refused goes above «Enviar». */
const FIELD_NOTES = ["reason", "project_id"];

function lineTitle(line: LineDraft, expenses: Expenses): string {
  const category = expenses.categories.find((candidate) => candidate.id === line.categoryId)?.name ?? "Categoría de la factura";
  const amount = plainAmount(line.amount);
  return `${category} · ${amount === null ? line.amount : money(amount)}`;
}

function lineSubtitle(line: LineDraft): string {
  const kinds = [line.invoice?.kind, line.receipt?.kind].filter((kind) => kind !== undefined);
  return `${dateSpan(line.spentOn, line.spentOn)} · ${receiptsWords(kinds)}`;
}

function LineCard({ line, index, expenses, errors, onEdit, onRemove }: { line: LineDraft; index: number; expenses: Expenses; errors: LineErrors; onEdit: () => void; onRemove: () => void }) {
  const theme = useTheme();
  const title = lineTitle(line, expenses);
  const subtitle = lineSubtitle(line);
  const number = String(index + 1);
  return (
    <View testID={`expense-line-${String(index)}`} style={[styles.card, { backgroundColor: theme.container, borderRadius: Platform.OS === "android" ? 16 : 14 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Gasto ${number}: ${title}, ${subtitle}`} onPress={onEdit} style={styles.cardBody}>
        <Text style={[styles.cardTitle, { color: theme.foreground }]}>{title}</Text>
        <Text style={[styles.cardText, { color: theme.mutedForeground }]}>{subtitle}</Text>
        {Object.values(errors).map((message) => (
          <Text key={message} style={[styles.cardText, { color: theme.danger }]}>{message}</Text>
        ))}
      </Pressable>
      <Button kind="plain" small danger title="Quitar" accessibilityLabel={`Quitar gasto ${number}`} onPress={onRemove} />
    </View>
  );
}

function Projects({ expenses, value, error, onChange }: { expenses: Expenses; value: string | null; error: string | undefined; onChange: (id: string | null) => void }) {
  const theme = useTheme();
  if (expenses.projects.length === 0) return null;
  const options = [{ id: null, name: "Sin proyecto" }, ...expenses.projects];
  return (
    <View style={styles.group}>
      <ListGroup title="Proyecto (opcional)">
        {options.map((project, index) => (
          <Pressable key={project.id ?? "none"} accessibilityRole="radio" accessibilityLabel={project.name} accessibilityState={{ checked: project.id === value }} onPress={() => {
            onChange(project.id);
          }}>
            <ListRow first={index === 0} title={project.name} trailing={project.id === value ? <Icon name={ICONS.check} color={theme.primary} /> : null} />
          </Pressable>
        ))}
      </ListGroup>
      {error === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>}
    </View>
  );
}

/** What the server or this screen said, less the field the person is now fixing. */
function without(fields: Record<string, string>, key: string): Record<string, string> {
  return Object.fromEntries(Object.entries(fields).filter(([field]) => field !== key));
}

/** Whole cents as the plain amount the API and money() read: 35050 → "350.50". */
function centsText(cents: number): string {
  return `${String(Math.floor(cents / 100))}.${String(cents % 100).padStart(2, "0")}`;
}

function linesWord(count: number): string {
  return count === 1 ? "1 gasto" : `${String(count)} gastos`;
}

function RequestForm({ session, expenses }: { session: WorkerSession; expenses: Expenses }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const setSession = useSession((state) => state.setSession);
  const keys = useRef(0);
  const [reason, setReason] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [editing, setEditing] = useState<{ line: LineDraft; isNew: boolean } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [lineErrors, setLineErrors] = useState<Record<string, LineErrors>>({});
  const [used, setUsed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function newLine(): LineDraft {
    keys.current += 1;
    const [only] = expenses.categories;
    return {
      key: String(keys.current),
      categoryId: expenses.categories.length === 1 && only !== undefined ? only.id : null,
      amount: "",
      spentOn: expenses.today,
      description: "",
      overrunReason: "",
      receipt: null,
      invoice: null,
    };
  }

  if (editing !== null) {
    return (
      <LineSheet
        initial={editing.line}
        errors={lineErrors[editing.line.key] ?? {}}
        expenses={expenses}
        isNew={editing.isNew}
        onClose={() => {
          setEditing(null);
        }}
        onSave={(saved) => {
          setLines((current) => (editing.isNew ? [...current, saved] : current.map((line) => (line.key === saved.key ? saved : line))));
          setLineErrors((current) => ({ ...current, [saved.key]: {} }));
          setFields((current) => without(current, "lines"));
          setEditing(null);
        }}
      />
    );
  }

  async function send() {
    const draft = { reason, projectId, lines };
    const problems = draftProblems(draft, { today: expenses.today, caps: expenses.caps, limits: expenses.limits });
    setNotice(null);
    setUsed(false);
    if (hasProblems(problems)) {
      setFields(problems.fields);
      setLineErrors(Object.fromEntries(lines.map((line, index) => [line.key, problems.lines[index] ?? {}])));
      return;
    }
    setBusy(true);
    try {
      const result = await submitReimbursement(session, draft, setSession);
      if (result.kind === "refused") {
        const refused = refusalsFrom(result.fields);
        setFields(refused.fields);
        setLineErrors(Object.fromEntries(lines.map((line, index) => [line.key, refused.lines[index] ?? {}])));
        setUsed(seemsSent(result.fields));
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["expenses"] });
      router.replace({ pathname: "/expenses/[id]", params: { id: result.id, sent: "1" } });
    } catch (error) {
      // Nothing written is lost: the person tries again when there is a connection.
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const total = lines.reduce((sum, line) => sum + (toCents(line.amount) ?? 0), 0);
  const others = Object.entries(fields).filter(([key]) => !FIELD_NOTES.includes(key));
  const full = lines.length >= expenses.limits.maxLines;
  return (
    <Sheet title="Pedir reembolso" onClose={() => {
      router.back();
    }}>
      <Text style={[styles.lead, { color: theme.mutedForeground }]}>Lo que usted pagó y quiere que le devuelvan. Cada gasto lleva su comprobante.</Text>
      <View style={styles.group}>
        <ReasonField value={reason} onChange={(text) => {
          setReason(text);
          setFields((current) => without(current, "reason"));
        }} placeholder="Para qué fueron estos gastos" min={5} max={1000} />
        {fields["reason"] === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{fields["reason"]}</Text>}
      </View>
      <Projects expenses={expenses} value={projectId} error={fields["project_id"]} onChange={(id) => {
        setProjectId(id);
        setFields((current) => without(current, "project_id"));
      }} />
      <View style={styles.group}>
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.mutedForeground }]}>Gastos</Text>
        {lines.map((line, index) => (
          <LineCard
            key={line.key}
            line={line}
            index={index}
            expenses={expenses}
            errors={lineErrors[line.key] ?? {}}
            onEdit={() => {
              setEditing({ line, isNew: false });
            }}
            onRemove={() => {
              setLines((current) => current.filter((candidate) => candidate.key !== line.key));
            }}
          />
        ))}
        {full ? (
          <Text style={[styles.help, { color: theme.mutedForeground }]}>{`Una solicitud lleva a lo más ${linesWord(expenses.limits.maxLines)}. Para más, haga otra solicitud.`}</Text>
        ) : (
          <Button kind="secondary" title="Agregar gasto" onPress={() => {
            setEditing({ line: newLine(), isNew: true });
          }} />
        )}
        {lines.length > 0 ? <Text style={[styles.total, { color: theme.foreground }]}>{`Total: ${money(centsText(total))}`}</Text> : null}
      </View>
      {others.map(([key, message]) => <Note key={key} kind="warn">{message}</Note>)}
      {used ? (
        <>
          <Note kind="warn">Puede que esta solicitud ya se haya enviado: uno de sus comprobantes ya aparece en otro gasto. Revise sus solicitudes antes de enviarla de nuevo.</Note>
          <Button kind="secondary" title="Ver mis solicitudes" onPress={() => {
            router.back();
          }} />
        </>
      ) : null}
      {notice === null ? null : <Note kind="warn">{notice}</Note>}
      <Button title="Enviar solicitud" disabled={busy} onPress={() => void send()} />
    </Sheet>
  );
}

/** «Pedir reembolso»: the reason, a project if it has one, and each expense with its receipt; seen before it is sent. */
export default function RequestScreen() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useExpenses(session, 1);

  if (session === null || data === undefined) return <LoadState error={error} onRetry={() => void refetch()} onBack={() => {
    router.back();
  }} absent={{ title: "Gastos ya no está disponible", detail: "Su empresa ya no ofrece Gastos en la app. Si cree que es un error, avise a Recursos Humanos." }} />;
  if (!data.canAsk) {
    return (
      <Sheet title="Pedir reembolso" onClose={() => {
        router.back();
      }}>
        <Text style={[styles.lead, { color: theme.foreground }]}>Pedir un reembolso nuevo no está disponible en su centro de trabajo.</Text>
      </Sheet>
    );
  }
  return <RequestForm session={session} expenses={data} />;
}

const styles = StyleSheet.create({
  lead: { fontSize: 15, lineHeight: 21, fontWeight: "400", marginTop: -spacing.sm },
  group: { gap: spacing.sm },
  heading: { fontSize: 13, fontWeight: "500", marginHorizontal: spacing.md },
  help: { fontSize: 14, lineHeight: 19, marginHorizontal: spacing.md },
  error: { fontSize: 14, fontWeight: "400", marginHorizontal: spacing.md },
  total: { fontSize: 17, fontWeight: "600", marginHorizontal: spacing.md, fontVariant: ["tabular-nums"] },
  card: { paddingLeft: spacing.md, paddingRight: spacing.xs, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  cardBody: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 17, fontWeight: "400" },
  cardText: { fontSize: 14, fontWeight: "400" },
});
