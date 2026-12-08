import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { type Coordinates, metersBetween } from "../../lib/geo";
import type { Zone } from "../../lib/punch";
import { type Box, fitZoom, metersPerPixel, project, tilesAround } from "../../lib/tiles";
import { fonts, useTheme } from "../../lib/tokens";

// OpenStreetMap asks every app to say who it is.
const HEADERS = { "User-Agent": "HumetriaApp/1.1 (+https://humetria.com.mx)" };
const PIN = 22;

/** Android's map under a mark: OpenStreetMap's streets, the zone's circle in the middle and the pin where it was taken. */
export function TileMap({ at, zone, height }: { at: Coordinates; zone: Zone | null; height: number }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const center = zone ?? at;
  const reach = zone === null ? 120 : Math.max(zone.radius, metersBetween(zone, at));
  const zoom = fitZoom(center.latitude, reach, height);
  const box: Box = { width, height };
  const pin = project(at, center, zoom, box);
  const radius = zone === null ? 0 : zone.radius / metersPerPixel(center.latitude, zoom);

  return (
    <View style={StyleSheet.absoluteFill} onLayout={(event) => { setWidth(event.nativeEvent.layout.width); }}>
      {width === 0 ? null : tilesAround(center, zoom, box).map((tile) => (
        <Image key={tile.key} source={{ uri: tile.url, headers: HEADERS }} style={[styles.tile, { left: tile.left, top: tile.top }]} />
      ))}
      {zone === null || width === 0 ? null : (
        <View style={[styles.zone, {
          left: width / 2 - radius, top: height / 2 - radius, width: radius * 2, height: radius * 2,
          borderColor: theme.primary, backgroundColor: "rgba(11,122,111,0.14)",
        }]} />
      )}
      {width === 0 ? null : (
        <View style={[styles.pin, { left: pin.x - PIN / 2, top: pin.y - PIN / 2, backgroundColor: theme.primary, borderColor: "#FFFFFF" }]} />
      )}
      <Text style={styles.credit}>© OpenStreetMap</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { position: "absolute", width: 256, height: 256 },
  zone: { position: "absolute", borderRadius: 999, borderWidth: 2 },
  pin: { position: "absolute", width: PIN, height: PIN, borderRadius: 999, borderWidth: 3, elevation: 3 },
  credit: { position: "absolute", right: 6, bottom: 4, fontSize: 10, color: "#3A4744", backgroundColor: "rgba(255,255,255,0.75)", paddingHorizontal: 4, borderRadius: 4, fontFamily: fonts.regular },
});
