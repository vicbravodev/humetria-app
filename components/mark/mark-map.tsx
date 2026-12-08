import { AppleMaps } from "expo-maps";
import { Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";

import { Icon, ICONS } from "../../lib/components/Icon";
import { type Coordinates, offsetMeters } from "../../lib/geo";
import type { Zone } from "../../lib/punch";
import { fonts, useTheme } from "../../lib/tokens";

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

/** A few streets and blocks behind the drawing, as the canvas, so the pin reads as a place. */
function Streets() {
  const theme = useTheme();
  const road = theme.card;
  const block = theme.containerHigh;
  return (
    <>
      <Line x1={-200} y1={-27} x2={200} y2={-27} stroke={road} strokeWidth={10} />
      <Line x1={-200} y1={43} x2={200} y2={43} stroke={road} strokeWidth={7} />
      <Line x1={-108} y1={-85} x2={-108} y2={85} stroke={road} strokeWidth={9} />
      <Line x1={50} y1={-85} x2={50} y2={85} stroke={road} strokeWidth={12} />
      <Line x1={-220} y1={-65} x2={220} y2={60} stroke={road} strokeWidth={6} />
      <Path d="M-184 -5h62v36h-62z" fill={block} />
      <Path d="M-84 -9h120v40h-120z" fill={block} />
      <Path d="M78 -5h70v34h-70z" fill={block} />
      <Path d="M-84 59h60v30h-60z" fill={block} />
    </>
  );
}

/**
 * Android draws the place itself: Google's map needs a key of the company's account. The zone's circle at the middle and
 * the pin where the mark was taken, or the pin alone at the middle.
 */
function Drawing({ at, zone }: { at: Coordinates; zone: Zone | null }) {
  const theme = useTheme();
  const { east, north } = zone === null ? { east: 0, north: 0 } : offsetMeters(zone, at);
  const reach = zone === null ? 1 : Math.max(zone.radius, Math.hypot(east, north)) * 1.6;
  const scale = HEIGHT / 2 / reach;
  return (
    <Svg width="100%" height={HEIGHT} viewBox={`-200 ${String(-HEIGHT / 2)} 400 ${String(HEIGHT)}`} preserveAspectRatio="xMidYMid slice">
      <Streets />
      {zone === null ? null : (
        <Circle cx={0} cy={0} r={zone.radius * scale} fill={theme.primary} fillOpacity={0.14} stroke={theme.primary} strokeWidth={2} />
      )}
      <Circle cx={east * scale} cy={-north * scale} r={11} fill={theme.primary} stroke={theme.card} strokeWidth={3} />
    </Svg>
  );
}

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
          <Drawing at={at} zone={zone} />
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
