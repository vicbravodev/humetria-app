import { useState } from "react";
import { Image, StyleSheet, Text, useColorScheme, View } from "react-native";
import Svg, { Line } from "react-native-svg";

import type { Coordinates } from "../../lib/geo";
import type { MarkView } from "../../lib/mark-view";
import type { Zone } from "../../lib/punch";
import { fitZoom, metersPerPixel, project, tilesAround } from "../../lib/tiles";
import { fonts, useTheme } from "../../lib/tokens";

// OpenStreetMap asks every app to say who it is.
const HEADERS = { "User-Agent": "HumetriaApp/1.1 (+https://humetria.com.mx)" };
const PIN = 22;

interface TileMapProps {
  at: Coordinates;
  zone: Zone | null;
  view: MarkView;
  height: number;
}

/** The phone's own «you are here» blue: the person, not the company. */
export const HERE = "#2A6FDB";

/** Android's map under a mark: OpenStreetMap's streets, the zone's circle, the pin and, outside, the line between them. */
export function TileMap({ at, zone, view, height }: TileMapProps) {
  const theme = useTheme();
  const dark = useColorScheme() === "dark";
  const [width, setWidth] = useState(0);
  const zoom = fitZoom(view.center.latitude, view.reach, height);
  const box = { width, height };
  const pin = project(at, view.center, zoom, box);
  const goal = zone === null ? null : project(zone, view.center, zoom, box);
  const radius = zone === null ? 0 : Math.max(zone.radius / metersPerPixel(zone.latitude, zoom), 6);

  return (
    <View style={StyleSheet.absoluteFill} onLayout={(event) => { setWidth(event.nativeEvent.layout.width); }}>
      {width === 0 ? null : (
        <>
          {tilesAround(view.center, zoom, box).map((tile) => (
            <Image key={tile.key} source={{ uri: tile.url, headers: HEADERS }} style={[styles.tile, { left: tile.left, top: tile.top }]} />
          ))}
          {/* OpenStreetMap's streets are light: in dark mode they are dimmed to sit with the app. */}
          {dark ? <View style={[StyleSheet.absoluteFill, styles.dim]} /> : null}
          {goal === null || !view.route ? null : (
            <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
              <Line x1={pin.x} y1={pin.y} x2={goal.x} y2={goal.y} stroke={theme.primary} strokeWidth={3} strokeDasharray="6 6" strokeLinecap="round" />
            </Svg>
          )}
          {goal === null ? null : (
            <View style={[styles.zone, {
              left: goal.x - radius, top: goal.y - radius, width: radius * 2, height: radius * 2,
              borderColor: theme.primary, backgroundColor: `${theme.primary}1F`,
            }]} />
          )}
          <View style={[styles.pin, { left: pin.x - PIN / 2, top: pin.y - PIN / 2, backgroundColor: HERE, borderColor: "#FFFFFF" }]} />
        </>
      )}
      <Text style={styles.credit}>© OpenStreetMap</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { position: "absolute", width: 256, height: 256 },
  dim: { backgroundColor: "rgba(11,18,17,0.45)" },
  zone: { position: "absolute", borderRadius: 999, borderWidth: 2 },
  pin: { position: "absolute", width: PIN, height: PIN, borderRadius: 999, borderWidth: 3, elevation: 3 },
  credit: { position: "absolute", right: 6, bottom: 4, fontSize: 13, color: "#3A4744", backgroundColor: "rgba(255,255,255,0.75)", paddingHorizontal: 4, borderRadius: 4, fontFamily: fonts.regular },
});
