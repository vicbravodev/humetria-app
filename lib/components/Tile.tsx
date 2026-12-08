import { Platform, StyleSheet, View } from "react-native";

import { useTheme } from "../tokens";
import { Icon, type IconName } from "./Icon";

interface TileProps {
  icon: IconName;
}

/** The icon at the start of a row, on the accent. */
export function Tile({ icon }: TileProps) {
  const theme = useTheme();
  const size = Platform.OS === "android" ? 40 : 36;

  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: size / 2 - 6, backgroundColor: theme.accent }]}>
      <Icon name={icon} color={theme.primary} />
    </View>
  );
}

const styles = StyleSheet.create({ tile: { alignItems: "center", justifyContent: "center" } });
