import { Platform, StyleSheet, Text, View } from "react-native";

import type { KeyPlace } from "../../hooks/use-key-place";
import { Icon, ICONS } from "../../lib/components/Icon";
import { initials } from "../../lib/initials";
import { fonts, radius, useTheme } from "../../lib/tokens";
import type { HomeCompany } from "../../types/worker";
import { LogoChip } from "../home/logo-chip";

const KEY_LINE: Record<Exclude<KeyPlace, null>, string> = {
  chip: "Llave en el chip seguro de este teléfono",
  phone: "Llave guardada en este teléfono",
};

interface BadgeCardProps {
  company: HomeCompany;
  fullName: string;
  /** The person's center, or the company's name where the day does not say one. */
  place: string;
  keyPlace: KeyPlace;
}

/** Cuenta opens on the person's badge: the company's band with its slot, the initials, the name, the center and the key. */
export function BadgeCard({ company, fullName, place, keyPlace }: BadgeCardProps) {
  const theme = useTheme();
  const android = Platform.OS === "android";
  return (
    <View accessibilityLabel="Su gafete" style={[styles.card, { backgroundColor: theme.card, borderRadius: android ? 24 : radius.card }, theme.dark ? null : styles.shadow]}>
      <View style={[styles.band, { backgroundColor: theme.band }]}>
        <View style={[styles.slot, { backgroundColor: theme.page }]} />
        <LogoChip company={company} />
      </View>
      <View style={styles.body}>
        <View style={[styles.avatar, { backgroundColor: theme.soft, borderColor: theme.card }]}>
          <Text style={[styles.initials, { color: theme.onSoft }]}>{initials(fullName)}</Text>
        </View>
        <Text style={[styles.name, { color: theme.ink }]}>{fullName}</Text>
        <Text style={[styles.place, { color: theme.ink2 }]}>{place}</Text>
        {keyPlace === null ? null : (
          <View style={[styles.key, { backgroundColor: theme.fill }]}>
            <Icon name={ICONS.key} color={theme.ok} size={18} />
            <Text style={[styles.keyText, { color: theme.ink2 }]}>{KEY_LINE[keyPlace]}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: "hidden" },
  shadow: { shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 15, shadowOffset: { width: 0, height: 10 }, elevation: 2 },
  band: { alignItems: "center", paddingTop: 22, paddingBottom: 46, paddingHorizontal: 16 },
  slot: { position: "absolute", top: 10, width: 44, height: 8, borderRadius: 4 },
  body: { alignItems: "center", paddingHorizontal: 16, paddingBottom: 16, marginTop: -34 },
  avatar: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, alignItems: "center", justifyContent: "center" },
  initials: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 30 },
  name: { marginTop: 8, fontSize: 22, lineHeight: 28, fontWeight: Platform.OS === "android" ? "500" : "700", textAlign: "center" },
  place: { marginTop: 2, fontSize: 15, lineHeight: 20, textAlign: "center" },
  key: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12 },
  keyText: { fontSize: 13, lineHeight: 18, flexShrink: 1 },
});
