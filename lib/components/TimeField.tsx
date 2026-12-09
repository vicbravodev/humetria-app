import { DatePicker, Host as SwiftHost } from "@expo/ui/swift-ui";
import { datePickerStyle, environment, labelsHidden } from "@expo/ui/swift-ui/modifiers";
import { Host as ComposeHost, TimePickerDialog } from "@expo/ui/jetpack-compose";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { clockDate, timeOfClock } from "../correction";
import { figures, useTheme } from "../tokens";
import { clockLabel } from "../week";
import { ListRow } from "./ListGroup";

interface TimeFieldProps {
  label: string;
  /** `H:i`, or blank while the hour is still to be chosen. */
  value: string;
  /** Where a blank hour starts. */
  usual: string;
  onChange: (time: string) => void;
  subtitle?: string;
  first?: boolean;
  /** What the hour was: struck through beside the new one when it changes; null for an hour that is new («—»). */
  was?: string | null;
  /** iOS: the row whose hour the wheel under the list is turning. */
  selected?: boolean;
  /** iOS: hand the wheel to this row. */
  onSelect?: () => void;
}

/** The hour as it was, struck through, only when it changes. */
function wasLabel(was: string | null | undefined, value: string): string | null {
  if (was === undefined) return null;
  if (was === null) return "—";
  return was === value ? null : clockLabel(was);
}

function Struck({ text }: { text: string | null }) {
  const theme = useTheme();
  if (text === null) return null;
  return <Text style={[styles.was, { color: theme.ink3 }]}>{text}</Text>;
}

function Chip({ value, was, selected }: { value: string; was: string | null | undefined; selected: boolean }) {
  const theme = useTheme();
  const before = wasLabel(was, value);
  const changed = before !== null;
  const ring = selected || changed ? theme.acc : "transparent";
  return (
    <View style={styles.trailing}>
      <Struck text={before} />
      {/* The new hour on a chip: soft when it changes, ringed in the accent when it changes or the wheel is on it. */}
      <Text
        style={[
          styles.chip,
          { borderColor: ring },
          changed ? { backgroundColor: theme.soft, color: theme.onSoft } : { backgroundColor: theme.fill, color: value === "" ? theme.ink2 : theme.ink },
        ]}
      >
        {value === "" ? "Sin hora" : clockLabel(value)}
      </Text>
    </View>
  );
}

function rowLabel(label: string, value: string, was: string | null | undefined): string {
  const before = wasLabel(was, value);
  const shown = value === "" ? "sin hora" : clockLabel(value);
  return `${label}, ${shown}${before === null || before === "—" ? "" : `, antes ${before}`}. Cambiar la hora`;
}

/** The wheel under the list on iPhone (canvas «Corregir un día»): turns the hour of the row that is selected. */
export function TimeWheel({ label, value, usual, onChange }: { label: string; value: string; usual: string; onChange: (time: string) => void }) {
  const theme = useTheme();
  return (
    <View accessibilityLabel={`Hora de ${label}`} style={[styles.wheel, { backgroundColor: theme.card }]}>
      <SwiftHost matchContents>
        {/* A 24-hour clock, as the marks and the time clock speak: Spain's Spanish counts the hours that way. */}
        <DatePicker
          modifiers={[datePickerStyle("wheel"), labelsHidden(), environment("locale", "es_ES")]}
          displayedComponents={["hourAndMinute"]}
          selection={clockDate(value, usual)}
          onDateChange={(date) => {
            onChange(timeOfClock(date));
          }}
        />
      </SwiftHost>
      <Text style={[styles.caption, { color: theme.ink2 }]}>Reloj de 24 horas, como el checador.</Text>
    </View>
  );
}

/** An hour of the day in a list row: on iOS the row hands the wheel below to its hour, on Android it opens Material's clock. */
export function TimeField(props: TimeFieldProps) {
  const { label, value, usual, onChange, subtitle, first = false, was, selected = false, onSelect } = props;
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const optional = subtitle === undefined ? {} : { subtitle };
  const android = Platform.OS === "android";

  return (
    <>
      <ListRow
        title={label}
        {...optional}
        first={first}
        accessibilityLabel={rowLabel(label, value, was)}
        selected={selected && !android}
        trailing={<Chip value={value} was={was} selected={selected && !android} />}
        onPress={() => {
          if (android) setOpen(true);
          else onSelect?.();
        }}
      />
      {android && open ? (
        <ComposeHost>
          <TimePickerDialog
            initialDate={clockDate(value, usual).toISOString()}
            is24Hour
            color={theme.acc}
            confirmButtonLabel="Aceptar"
            dismissButtonLabel="Cancelar"
            onDateSelected={(date) => {
              setOpen(false);
              onChange(timeOfClock(date));
            }}
            onDismissRequest={() => {
              setOpen(false);
            }}
          />
        </ComposeHost>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  wheel: { borderRadius: 16, paddingVertical: 8, alignItems: "center", gap: 4 },
  caption: { fontSize: 13, fontWeight: "400", paddingBottom: 6 },
  trailing: { flexDirection: "row", alignItems: "center", gap: 8 },
  was: { ...figures.cell, fontSize: 15, lineHeight: 20, textDecorationLine: "line-through" },
  chip: { ...figures.cell, fontSize: 17, lineHeight: 20, minWidth: 62, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 2, overflow: "hidden", textAlign: "center" },
});
