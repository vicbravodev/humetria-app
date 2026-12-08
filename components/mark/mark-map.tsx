import { AppleMaps } from "expo-maps";
import { Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { Icon, ICONS } from "../../lib/components/Icon";
import { type Coordinates, offsetMeters } from "../../lib/geo";
import type { Zone } from "../../lib/punch";
import { fonts, useTheme } from "../../lib/tokens";

interface MarkMapProps {
  at: Coordinates;
  zone: Zone;
  inside: boolean;
  center: string;
}

const HEIGHT = 170;

/**
 * Android draws the zone itself: Google's map needs a key of the company's account, and a drawing of the circle and the pin
 * says the same. Its scale fits the circle and the pin with room around them.
 */
function ZoneDrawing({ at, zone }: { at: Coordinates; zone: Zone }) {
  const theme = useTheme();
  const { east, north } = offsetMeters(zone, at);
  const reach = Math.max(zone.radius, Math.hypot(east, north)) * 1.6;
  const scale = HEIGHT / 2 / reach;
  return (
    <Svg width="100%" height={HEIGHT} viewBox={`-200 ${String(-HEIGHT / 2)} 400 ${String(HEIGHT)}`} preserveAspectRatio="xMidYMid slice">
      <Circle cx={0} cy={0} r={zone.radius * scale} fill={theme.primary} fillOpacity={0.14} stroke={theme.primary} strokeWidth={2} />
      <Circle cx={east * scale} cy={-north * scale} r={11} fill={theme.primary} stroke={theme.card} strokeWidth={3} />
    </Svg>
  );
}

/** Where the mark was taken, over the zone of the center: a still picture, with whether it fell inside. */
export function MarkMap({ at, zone, inside, center }: MarkMapProps) {
  const theme = useTheme();
  const label = `Mapa: marcó ${inside ? "dentro" : "fuera"} de la zona de ${center}`;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.map, { backgroundColor: theme.container }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Platform.OS === "ios" ? (
          <AppleMaps.View
            style={StyleSheet.absoluteFill}
            cameraPosition={{ coordinates: at, zoom: 16 }}
            circles={[{ center: zone, radius: zone.radius, color: "rgba(11,122,111,0.14)", lineColor: theme.primary, lineWidth: 2 }]}
            markers={[{ coordinates: at }]}
            uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, scaleBarEnabled: false, togglePitchEnabled: false }}
          />
        ) : (
          <ZoneDrawing at={at} zone={zone} />
        )}
      </View>
      <View style={[styles.pill, { backgroundColor: theme.card }]}>
        <Icon name={inside ? ICONS.check : ICONS.pin} color={inside ? theme.primary : theme.warningForeground} size={16} />
        <Text style={[styles.pillText, { color: theme.foreground }]}>{inside ? "Dentro de la zona" : "Fuera de la zona"}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: HEIGHT, borderRadius: 26, overflow: "hidden" },
  pill: { position: "absolute", left: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  pillText: { fontSize: 13, fontFamily: fonts.semibold },
});
