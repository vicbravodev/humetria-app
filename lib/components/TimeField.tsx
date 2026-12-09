import { DatePicker, Host as SwiftHost } from "@expo/ui/swift-ui";
import { environment } from "@expo/ui/swift-ui/modifiers";
import { Host as ComposeHost, TimePickerDialog } from "@expo/ui/jetpack-compose";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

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

function IosTime({ label, value, usual, onChange, was }: TimeFieldProps) {
  const theme = useTheme();
  if (value === "") {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Elegir la hora de ${label}`} hitSlop={8} onPress={() => {
        onChange(usual);
      }}>
        <Text style={[styles.choose, { color: theme.acc }]}>Elegir</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.trailing}>
      <Struck text={wasLabel(was, value)} />
      <SwiftHost matchContents>
      {/* A 24-hour clock, as the marks and the time clock speak: Spain's Spanish counts the hours that way. */}
      <DatePicker modifiers={[environment("locale", "es_ES")]} displayedComponents={["hourAndMinute"]} selection={clockDate(value, usual)} onDateChange={(date) => {
        onChange(timeOfClock(date));
      }} />
      </SwiftHost>
    </View>
  );
}

/** An hour of the day in a list row: SwiftUI's compact picker on iOS, Material's clock dialog on Android. */
export function TimeField(props: TimeFieldProps) {
  const { label, value, usual, onChange, subtitle, first = false, was } = props;
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const optional = subtitle === undefined ? {} : { subtitle };

  if (Platform.OS !== "android") return <ListRow title={label} {...optional} first={first} trailing={<IosTime {...props} />} />;

  const shown = value === "" ? "sin hora" : clockLabel(value);
  const before = wasLabel(was, value);
  const changed = before !== null;
  return (
    <>
      <ListRow
        title={label}
        {...optional}
        first={first}
        accessibilityLabel={`${label}, ${shown}${before === null || before === "—" ? "" : `, antes ${before}`}. Cambiar la hora`}
        trailing={
          <View style={styles.trailing}>
            <Struck text={before} />
            {/* The new hour on a chip: ringed in the accent when it changes, as the canvas draws it. */}
            <Text
              style={[
                styles.chip,
                changed ? { backgroundColor: theme.soft, color: theme.onSoft, borderColor: theme.acc } : { backgroundColor: theme.fill, color: value === "" ? theme.ink2 : theme.ink, borderColor: "transparent" },
              ]}
            >
              {value === "" ? "Sin hora" : shown}
            </Text>
          </View>
        }
        onPress={() => {
          setOpen(true);
        }}
      />
      {open ? (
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
  choose: { fontSize: 17, fontWeight: "500" },
  trailing: { flexDirection: "row", alignItems: "center", gap: 8 },
  was: { ...figures.cell, fontSize: 15, lineHeight: 20, textDecorationLine: "line-through" },
  chip: { ...figures.cell, fontSize: 17, lineHeight: 20, minWidth: 62, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 2, overflow: "hidden", textAlign: "center" },
});
