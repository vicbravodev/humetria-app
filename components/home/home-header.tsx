import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { GlassButton } from "../../lib/components/GlassButton";
import { initials } from "../../lib/initials";
import { fonts, useTheme } from "../../lib/tokens";

/** The company at the top of Inicio, and the person's initials in glass, which open the account. */
export function HomeHeader({ company, person }: { company: string; person: string | null }) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <View style={styles.company}>
        <View style={[styles.mark, { backgroundColor: theme.accent }]}>
          <Text style={[styles.markText, { color: theme.primary }]}>{initials(company)}</Text>
        </View>
        <Text numberOfLines={1} style={[styles.name, { color: theme.foreground }]}>{company}</Text>
      </View>
      {person !== null ? (
        <GlassButton label="Cuenta" onPress={() => { router.push("/account"); }}>
          <Text style={[styles.person, { color: theme.primary }]}>{initials(person)}</Text>
        </GlassButton>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  company: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  mark: { width: 32, height: 32, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  markText: { fontSize: 13, fontFamily: fonts.semibold },
  name: { fontSize: 15, fontFamily: fonts.semibold, flexShrink: 1 },
  person: { fontSize: 15, fontFamily: fonts.semibold },
});
