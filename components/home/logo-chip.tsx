import { Image, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../lib/tokens";
import type { HomeCompany } from "../../types/worker";

const LOGO_HEIGHT = 22;
const MAX_WIDTH = 150;

/**
 * The company on its band: its logo on a white chip, so any logo reads on any color; without a logo, its initials in a circle
 * of the band's text color and its name, on a pill the band shows through (canvas «chip de empresa»).
 */
export function LogoChip({ company, outlined = false, onPaper = false }: { company: HomeCompany; outlined?: boolean; onPaper?: boolean }) {
  const theme = useTheme();
  const { logo } = company;
  if (logo !== null && logo.height > 0) {
    const width = Math.min(MAX_WIDTH, (logo.width / logo.height) * LOGO_HEIGHT);
    return (
      <View style={[styles.chip, styles.white, outlined ? styles.outlined : null]}>
        <Image accessibilityLabel={company.name} source={{ uri: logo.url }} resizeMode="contain" style={{ width, height: LOGO_HEIGHT }} />
      </View>
    );
  }
  // On a document's letterhead the initials take the band's color and the name the ink: there is no band behind.
  const pill = onPaper ? "transparent" : theme.dark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.55)";
  return (
    <View style={[styles.chip, styles.pill, onPaper ? styles.paper : null, { backgroundColor: pill }]} accessibilityLabel={company.name} accessible>
      <View style={[styles.initials, { backgroundColor: onPaper ? theme.band : theme.onBand }]}>
        <Text style={[styles.initialsText, { color: onPaper ? theme.onBand : theme.band }]}>{company.initials}</Text>
      </View>
      <Text numberOfLines={1} style={[styles.name, { color: onPaper ? theme.ink : theme.onBand }]}>{company.name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 8, height: 34, borderRadius: 17, overflow: "hidden", alignSelf: "flex-start", maxWidth: 230 },
  white: { paddingHorizontal: 12, backgroundColor: "#FFFFFF" },
  pill: { paddingLeft: 4, paddingRight: 12 },
  paper: { paddingLeft: 0 },
  outlined: { borderWidth: StyleSheet.hairlineWidth, borderColor: "#C9D4D0" },
  initials: { minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 3, alignItems: "center", justifyContent: "center" },
  initialsText: { fontSize: 12, fontWeight: "700" },
  name: { fontSize: 14, fontWeight: "500", flexShrink: 1 },
});
