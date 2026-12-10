import { AppleMaps } from "expo-maps";
import { Platform, StyleSheet, View } from "react-native";

import type { Coordinates } from "../../lib/geo";
import type { Zone } from "../../lib/punch";
import { useTheme } from "../../lib/tokens";
import { markView } from "../../lib/mark-view";
import { fitZoom } from "../../lib/tiles";
import { HERE, TileMap } from "./tile-map";

interface MarkMapProps {
  at: Coordinates;
  /** The zone's circle, when it fits beside the mark; null frames the mark alone. */
  zone: Zone | null;
  /** What the map shows, for the screen reader: the words under the time say it to the eye. */
  label: string;
  height: number;
}

/** The map on top of a mark, edge to edge and without words: where it was taken, and the zone in the company's color. */
export function MarkMap({ at, zone, label, height }: MarkMapProps) {
  const theme = useTheme();
  const view = markView(at, zone);
  const zoom = fitZoom(view.center.latitude, view.reach, height);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ height, overflow: "hidden", backgroundColor: theme.container }}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Platform.OS === "ios" ? (
          <AppleMaps.View
            style={StyleSheet.absoluteFill}
            cameraPosition={{ coordinates: view.center, zoom }}
            circles={zone === null ? [] : [{ center: zone, radius: zone.radius, color: `${theme.primary}1F`, lineColor: theme.primary, lineWidth: 2 }]}
            polylines={view.route && zone !== null ? [{ coordinates: [at, zone], color: theme.primary, width: 3 }] : []}
            markers={view.route && zone !== null
              ? [{ coordinates: at, title: "Aquí marcó", tintColor: HERE }, { coordinates: zone, systemImage: "building.2.fill", tintColor: theme.primary }]
              : [{ coordinates: at, tintColor: HERE }]}
            uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, scaleBarEnabled: false, togglePitchEnabled: false }}
          />
        ) : (
          <TileMap at={at} zone={zone} view={view} height={height} />
        )}
      </View>
    </View>
  );
}
