import { DatePicker, Host as SwiftHost } from "@expo/ui/swift-ui";
import { environment } from "@expo/ui/swift-ui/modifiers";
import { Host as ComposeHost, TimePickerDialog } from "@expo/ui/jetpack-compose";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text } from "react-native";

import { clockDate, timeOfClock } from "../correction";
import { fonts, useTheme } from "../tokens";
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
}

function IosTime({ label, value, usual, onChange }: TimeFieldProps) {
  const theme = useTheme();
  if (value === "") {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Elegir la hora de ${label}`} hitSlop={8} onPress={() => {
        onChange(usual);
      }}>
        <Text style={[styles.choose, { color: theme.primary }]}>Elegir</Text>
      </Pressable>
    );
  }
  return (
    <SwiftHost matchContents>
      {/* A 24-hour clock, as the marks and the time clock speak: Spain's Spanish counts the hours that way. */}
      <DatePicker modifiers={[environment("locale", "es_ES")]} displayedComponents={["hourAndMinute"]} selection={clockDate(value, usual)} onDateChange={(date) => {
        onChange(timeOfClock(date));
      }} />
    </SwiftHost>
  );
}

/** An hour of the day in a list row: SwiftUI's compact picker on iOS, Material's clock dialog on Android. */
export function TimeField(props: TimeFieldProps) {
  const { label, value, usual, onChange, subtitle, first = false } = props;
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const optional = subtitle === undefined ? {} : { subtitle };

  if (Platform.OS !== "android") return <ListRow title={label} {...optional} first={first} trailing={<IosTime {...props} />} />;

  const shown = value === "" ? "sin hora" : clockLabel(value);
  return (
    <>
      <ListRow
        title={label}
        {...optional}
        first={first}
        accessibilityLabel={`${label}, ${shown}. Cambiar la hora`}
        trailing={<Text style={[styles.value, { color: value === "" ? theme.mutedForeground : theme.primary }]}>{value === "" ? "Sin hora" : shown}</Text>}
        onPress={() => {
          setOpen(true);
        }}
      />
      {open ? (
        <ComposeHost>
          <TimePickerDialog
            initialDate={clockDate(value, usual).toISOString()}
            is24Hour
            color={theme.primary}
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
  choose: { fontSize: 17, fontFamily: fonts.medium },
  value: { fontSize: 17, fontFamily: fonts.medium },
});
