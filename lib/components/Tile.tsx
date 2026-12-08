import { Platform, StyleSheet, View } from "react-native";

import { useTheme } from "../tokens";
import { Icon, type IconName } from "./Icon";

interface TileProps {
  icon: IconName;
  large?: boolean;
}

/** The icon at the start of a row, on the accent. */
export function Tile({ icon, large = false }: TileProps) {
  const theme = useTheme();
  const size = large ? 48 : Platform.OS === "android" ? 40 : 36;

  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: size / 2 - 6, backgroundColor: theme.accent }]}>
      <Icon name={icon} color={theme.primary} size={large ? 24 : 20} />
    </View>
  );
}

const styles = StyleSheet.create({ tile: { alignItems: "center", justifyContent: "center" } });
