import { AppleMaps } from "expo-maps";
import { Platform, StyleSheet, Text, View } from "react-native";

import { Icon, ICONS } from "../../lib/components/Icon";
import type { Coordinates } from "../../lib/geo";
import type { Zone } from "../../lib/punch";
import { fonts, useTheme } from "../../lib/tokens";
import { TileMap } from "./tile-map";

interface MarkMapProps {
  at: Coordinates;
  /** The zone's circle, when it fits beside the mark; null draws the mark alone. */
  zone: Zone | null;
  /** Whether it fell inside the zone; null when the center has no zone to say it. */
  inside: boolean | null;
  center: string;
  /** How far the zone is, when it is too far to draw. */
  away?: string;
}

const HEIGHT = 170;

function label(inside: boolean | null, center: string, away: string | undefined): string {
  if (inside === null) return "Mapa: donde marcó";
  if (away !== undefined) return `Mapa: marcó a ${away} de la zona de ${center}`;
  return `Mapa: marcó ${inside ? "dentro" : "fuera"} de la zona de ${center}`;
}

/** Where the mark was taken, always: over the zone of the center when it is near, alone when it is not. */
export function MarkMap({ at, zone, inside, center, away }: MarkMapProps) {
  const theme = useTheme();

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label(inside, center, away)} style={[styles.map, { backgroundColor: theme.container }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Platform.OS === "ios" ? (
          <AppleMaps.View
            style={StyleSheet.absoluteFill}
            cameraPosition={{ coordinates: at, zoom: 16 }}
            circles={zone === null ? [] : [{ center: zone, radius: zone.radius, color: "rgba(11,122,111,0.14)", lineColor: theme.primary, lineWidth: 2 }]}
            markers={[{ coordinates: at }]}
            uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, scaleBarEnabled: false, togglePitchEnabled: false }}
          />
        ) : (
          <TileMap at={at} zone={zone} height={HEIGHT} />
        )}
      </View>
      {inside === null ? null : (
        <View style={[styles.pill, { backgroundColor: theme.card }]}>
          <Icon name={inside ? ICONS.check : ICONS.pin} color={inside ? theme.primary : theme.warningForeground} size={16} />
          <Text style={[styles.pillText, { color: theme.foreground }]}>{inside ? "Dentro de la zona" : "Fuera de la zona"}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: HEIGHT, borderRadius: 26, overflow: "hidden" },
  pill: { position: "absolute", left: 12, top: 12, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  pillText: { fontSize: 13, fontFamily: fonts.semibold },
});
