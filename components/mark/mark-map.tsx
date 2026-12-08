import { AppleMaps } from "expo-maps";
import { Platform, StyleSheet, Text, View } from "react-native";

import { Icon, ICONS } from "../../lib/components/Icon";
import type { Coordinates } from "../../lib/geo";
import type { Zone } from "../../lib/punch";
import { fonts, useTheme } from "../../lib/tokens";
import { markView } from "../../lib/mark-view";
import { fitZoom } from "../../lib/tiles";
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
  /** Outside the zone: how far it is, on the map beside the line. */
  distance?: string;
}

const HEIGHT = 170;

function label(inside: boolean | null, center: string, away: string | undefined): string {
  if (inside === null) return "Mapa: donde marcó";
  if (away !== undefined) return `Mapa: marcó a ${away} de la zona de ${center}`;
  return `Mapa: marcó ${inside ? "dentro" : "fuera"} de la zona de ${center}`;
}

/** Where the mark was taken, always: over the zone of the center when it is near, alone when it is not. */
export function MarkMap({ at, zone, inside, center, away, distance }: MarkMapProps) {
  const theme = useTheme();
  const view = markView(at, zone);
  const zoom = fitZoom(view.center.latitude, view.reach, HEIGHT);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label(inside, center, away)} style={[styles.map, { backgroundColor: theme.container }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Platform.OS === "ios" ? (
          <AppleMaps.View
            style={StyleSheet.absoluteFill}
            cameraPosition={{ coordinates: view.center, zoom }}
            circles={zone === null ? [] : [{ center: zone, radius: zone.radius, color: "rgba(11,122,111,0.14)", lineColor: theme.primary, lineWidth: 2 }]}
            polylines={view.route && zone !== null ? [{ coordinates: [at, zone], color: theme.primary, width: 3 }] : []}
            markers={view.route && zone !== null
              ? [{ coordinates: at, title: "Aquí marcó" }, { coordinates: zone, title: center, systemImage: "building.2.fill", tintColor: theme.primary }]
              : [{ coordinates: at }]}
            uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, scaleBarEnabled: false, togglePitchEnabled: false }}
          />
        ) : (
          <TileMap at={at} zone={zone} view={view} height={HEIGHT} />
        )}
      </View>
      {inside === null ? null : (
        <View style={[styles.pill, { backgroundColor: theme.card }]}>
          <Icon name={inside ? ICONS.check : ICONS.pin} color={inside ? theme.primary : theme.warningForeground} size={16} />
          <Text style={[styles.pillText, { color: theme.foreground }]}>{inside ? "Dentro de la zona" : "Fuera de la zona"}</Text>
        </View>
      )}
      {distance === undefined ? null : (
        <View style={[styles.pill, styles.distance, { backgroundColor: theme.card }]}>
          <Text style={[styles.pillText, { color: theme.foreground }]}>{distance}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: HEIGHT, borderRadius: 26, overflow: "hidden" },
  pill: { position: "absolute", left: 12, top: 12, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  distance: { top: undefined, left: undefined, right: 12, bottom: 12 },
  pillText: { fontSize: 13, fontFamily: fonts.semibold },
});
