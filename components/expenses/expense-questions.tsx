import { DatePicker, Host as SwiftHost } from "@expo/ui/swift-ui";
import { datePickerStyle, environment, labelsHidden } from "@expo/ui/swift-ui/modifiers";
import { DatePickerDialog, Host as ComposeHost } from "@expo/ui/jetpack-compose";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { RadioPills } from "../../lib/components/RadioPills";
import { addDays, dateOf, dayOf, utcDayOf } from "../../lib/calendar";
import { shortDay } from "../../lib/expense-words";
import type { Named } from "../../lib/expenses";
import { spacing, useTheme } from "../../lib/tokens";

/* The questions of an expense, shared by «Nuevo gasto» and the sheets that correct one. */

export type DayChoice = "today" | "yesterday" | "other";

/** The day an answer of «¿Qué día?» names. */
export function chosenDay(choice: DayChoice, other: string, today: string): string {
  return choice === "today" ? today : choice === "yesterday" ? addDays(today, -1) : other;
}

/** «¿Qué día?» answered as a day already kept was: «Hoy», «Ayer» or another day. */
export function dayChoiceOf(spentOn: string, today: string): DayChoice {
  return spentOn === today ? "today" : spentOn === addDays(today, -1) ? "yesterday" : "other";
}

/** «¿Qué día?»: Hoy · Ayer · Otro día, and the phone's own date picker for the other day, never after today. */
export function DayQuestion({ today, choice, other, error, onChoice, onOther }: { today: string; choice: DayChoice; other: string; error: string | undefined; onChoice: (choice: DayChoice) => void; onOther: (day: string) => void }) {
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
              onOther(utcDayOf(date));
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

/** «¿De qué fue?»: one category of those in use; «sugerida por la factura» when the invoice chose it. */
export function CategoryQuestion({ categories, value, suggested, error, onChange }: { categories: readonly Named[]; value: string | null; suggested: boolean; error: string | undefined; onChange: (id: string) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.question}>
      <Text style={[styles.label, { color: theme.ink2 }]}>{suggested ? "¿De qué fue? · sugerida por la factura" : "¿De qué fue?"}</Text>
      <RadioPills options={categories.map((option) => ({ value: option.id, label: option.name }))} value={value} onChange={onChange} />
      {error === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  question: { gap: spacing.sm },
  label: { fontSize: 13, fontWeight: "500", marginHorizontal: spacing.md },
  error: { fontSize: 14, fontWeight: "400", marginHorizontal: spacing.md },
});
