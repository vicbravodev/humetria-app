import { Image, StyleSheet, Text, View } from "react-native";

import { fonts } from "../../lib/tokens";
import type { HomeCompany } from "../../types/worker";

const LOGO_HEIGHT = 22;
const MAX_WIDTH = 150;

/**
 * The company's logo on a white chip, so any logo reads on any color; without a logo, its initials on its color and its name.
 * The chip is always white, so it uses the logo for light backgrounds.
 */
export function LogoChip({ company, tint, onTint, outlined = false }: { company: HomeCompany; tint: string; onTint: string; outlined?: boolean }) {
  const { logo } = company;
  const chip = outlined ? [styles.chip, styles.outlined] : styles.chip;
  if (logo !== null && logo.height > 0) {
    const width = Math.min(MAX_WIDTH, (logo.width / logo.height) * LOGO_HEIGHT);
    return (
      <View style={chip}>
        <Image accessibilityLabel={company.name} source={{ uri: logo.url }} resizeMode="contain" style={{ width, height: LOGO_HEIGHT }} />
      </View>
    );
  }
  return (
    <View style={chip} accessibilityLabel={company.name} accessible>
      <View style={[styles.initials, { backgroundColor: tint }]}>
        <Text style={[styles.initialsText, { color: onTint }]}>{company.initials}</Text>
      </View>
      <Text numberOfLines={1} style={styles.name}>{company.name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 8, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: "#FFFFFF", alignSelf: "flex-start", maxWidth: 220 },
  outlined: { borderWidth: StyleSheet.hairlineWidth, borderColor: "#C9D4D0" },
  initials: { minWidth: 22, height: 22, borderRadius: 6, paddingHorizontal: 3, alignItems: "center", justifyContent: "center" },
  initialsText: { fontSize: 13, fontFamily: fonts.semibold },
  name: { fontSize: 14, color: "#14211F", fontFamily: fonts.semibold, flexShrink: 1 },
});
