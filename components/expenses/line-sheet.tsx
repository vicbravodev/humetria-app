import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { DocumentCamera } from "../camera/document-camera";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { Note } from "../../lib/components/Note";
import { Sheet } from "../../lib/components/Sheet";
import { TextField } from "../../lib/components/TextField";
import { fileProblem, lineProblems, overrunCap, type LineErrors } from "../../lib/expense-form";
import { money } from "../../lib/expense-words";
import type { Expenses, LineDraft, PickedReceipt } from "../../lib/expenses";
import { spacing, useTheme } from "../../lib/tokens";
import { DayStepper } from "./day-stepper";
import { ReceiptPicker } from "./receipt-picker";

interface LineSheetProps {
  initial: LineDraft;
  /** What was wrong with it last time (the server's or this screen's), shown until the person changes it. */
  errors: LineErrors;
  expenses: Expenses;
  isNew: boolean;
  onSave: (line: LineDraft) => void;
  onClose: () => void;
}

function Categories({ expenses, value, invoice, error, onChange }: { expenses: Expenses; value: string | null; invoice: boolean; error: string | undefined; onChange: (id: string) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.group}>
      <ListGroup title="Categoría">
        {expenses.categories.map((category, index) => (
          <Pressable key={category.id} accessibilityRole="radio" accessibilityLabel={category.name} accessibilityState={{ checked: category.id === value }} onPress={() => {
            onChange(category.id);
          }}>
            <ListRow first={index === 0} title={category.name} trailing={category.id === value ? <Icon name={ICONS.check} color={theme.primary} /> : null} />
          </Pressable>
        ))}
      </ListGroup>
      {invoice ? <Text style={[styles.help, { color: theme.mutedForeground }]}>Con factura puede dejarla sin elegir: se toma de la factura.</Text> : null}
      {error === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>}
    </View>
  );
}

/** One expense of the request: its category, amount, day, description, why it passes the policy and its receipt. */
export function LineSheet({ initial, errors, expenses, isNew, onSave, onClose }: LineSheetProps) {
  const [line, setLine] = useState(initial);
  const [shown, setShown] = useState<LineErrors>(errors);
  const [camera, setCamera] = useState(false);
  const context = { today: expenses.today, caps: expenses.caps, limits: expenses.limits };
  const cap = overrunCap(line, expenses.caps);
  const category = expenses.categories.find((candidate) => candidate.id === line.categoryId);

  /** A change clears what was said of that field: the person is fixing it. */
  function change(patch: Partial<LineDraft>, fields: readonly (keyof LineErrors)[]) {
    setLine((current) => ({ ...current, ...patch }));
    setShown((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !fields.some((cleared) => cleared === field))));
  }

  if (camera) {
    return (
      <DocumentCamera
        reason="Para fotografiar el comprobante de su gasto. Solo usa la cámara mientras toma la foto."
        aim="Encuadre el comprobante completo, con buena luz"
        onTaken={(uri, size) => {
          setCamera(false);
          const photo: PickedReceipt = { uri, name: "comprobante.jpg", kind: "photo", size: null, pixels: size.width * size.height, mimeType: "image/jpeg" };
          const problem = fileProblem(photo, expenses.limits);
          if (problem === null) change({ receipt: photo }, ["receipt"]);
          else setShown((current) => ({ ...current, receipt: problem }));
        }}
        onCancel={() => {
          setCamera(false);
        }}
      />
    );
  }

  function save() {
    const problems = lineProblems(line, context);
    if (Object.keys(problems).length > 0) {
      setShown(problems);
      return;
    }
    onSave(line);
  }

  return (
    <Sheet title={isNew ? "Nuevo gasto" : "Editar gasto"} onClose={onClose} action={{ label: "Listo", accessibilityLabel: "Guardar el gasto", disabled: false, onPress: save }}>
      <Categories expenses={expenses} value={line.categoryId} invoice={line.invoice !== null} error={shown.category} onChange={(id) => {
        change({ categoryId: id }, ["category"]);
      }} />
      <TextField label="Monto en pesos" decimal value={line.amount} error={shown.amount} onChange={(amount) => {
        change({ amount }, ["amount", "overrunReason"]);
      }} />
      <DayStepper label="Día del gasto" value={line.spentOn} max={expenses.today} error={shown.spentOn} onChange={(spentOn) => {
        change({ spentOn }, ["spentOn"]);
      }} />
      <TextField label="Descripción (opcional)" multiline maxLength={500} value={line.description} error={shown.description} onChange={(description) => {
        change({ description }, ["description"]);
      }} />
      {cap === null ? null : (
        <>
          <Note kind="info">{`Su política acepta hasta ${money(cap)} por gasto de ${category?.name ?? "esta categoría"}. Puede enviarlo si nos dice por qué se pasó.`}</Note>
          <TextField label="Por qué se pasó" multiline maxLength={500} value={line.overrunReason} error={shown.overrunReason} onChange={(overrunReason) => {
            change({ overrunReason }, ["overrunReason"]);
          }} />
        </>
      )}
      <ReceiptPicker
        receipt={line.receipt}
        invoice={line.invoice}
        limits={expenses.limits}
        receiptError={shown.receipt}
        invoiceError={shown.invoice}
        onPicked={(file) => {
          if (file.kind === "xml") change({ invoice: file }, ["invoice", "receipt", "category"]);
          else change({ receipt: file }, ["receipt"]);
        }}
        onRefused={(field, message) => {
          setShown((current) => ({ ...current, [field]: message }));
        }}
        onRemove={(field) => {
          change(field === "invoice" ? { invoice: null } : { receipt: null }, [field]);
        }}
        onCamera={() => {
          setCamera(true);
        }}
      />
      <Button title="Guardar gasto" onPress={save} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  help: { fontSize: 14, lineHeight: 19, marginHorizontal: spacing.md },
  error: { fontSize: 14, fontWeight: "400", marginHorizontal: spacing.md },
});
