import { router } from "expo-router";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useBiometricName } from "../../hooks/use-biometric-name";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import { Enter } from "../../lib/components/Motion";
import { mondayOf } from "../../lib/calendar";
import { longDate } from "../../lib/day";
import { distanceLabel, drawable, nearestZone } from "../../lib/geo";
import { doneTitle, nextLine } from "../../lib/mark-messages";
import { enterPop } from "../../lib/motion";
import type { MarkResult, Position, Zone } from "../../lib/punch";
import { fonts, useTheme } from "../../lib/tokens";
import { MarkMap } from "./mark-map";

/** The map's height, as the canvas draws it, under the status bar. */
const MAP_HEIGHT = 300;

interface DoneStepProps {
  result: Extract<MarkResult, { ok: true }>;
  /** The mark read the center's QR. */
  qrRead: boolean;
  center: string | null;
  position: Position | null;
  zones: readonly Zone[];
  onDone: () => void;
}

interface Place {
  /** The words under the time: where, when it was inside or there is no zone. */
  line: string | null;
  /** The one amber notice when RH will see the mark flagged. */
  notice: string | null;
  map: { zone: Zone | null; label: string } | null;
}

/** Where the mark was taken, said once: the map draws it, the line or the amber notice says it. */
function placeOf(result: DoneStepProps["result"], center: string | null, position: Position | null, zones: readonly Zone[]): Place {
  const near = position === null ? null : nearestZone(position, zones);
  const outside = result.flag === "outside_zone" || result.flag === "away_center";
  const far = near === null ? "" : `, a ${distanceLabel(near.meters)}`;
  const notice = result.flag === "no_location"
    ? "Sin ubicación. Recursos Humanos la verá señalada."
    : outside ? `${result.flag === "away_center" ? "Fuera de su centro" : "Fuera de la zona"}${far}. Recursos Humanos la verá señalada.` : null;
  if (center === null || position === null) return { line: center, notice, map: null };
  if (near === null) return { line: center, notice, map: { zone: null, label: "Mapa: donde marcó" } };
  // A zone too far to share the map with the mark: the map frames the mark alone, the notice says how far.
  const fits = drawable(near);
  const label = fits ? `Mapa: marcó ${outside ? "fuera" : "dentro"} de la zona de ${center}` : `Mapa: marcó a ${distanceLabel(near.meters)} de la zona de ${center}`;
  const line = outside ? null : fits ? `${center}, a ${distanceLabel(near.meters)} del centro de la zona.` : center;
  return { line, notice, map: { zone: fits ? near.zone : null, label } };
}

function Chip({ icon, label }: { icon: IconName; label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: theme.secondaryContainer }]}>
      <Icon name={icon} color={theme.onSecondaryContainer} size={16} />
      <Text style={[styles.chipText, { color: theme.onSecondaryContainer }]}>{label}</Text>
    </View>
  );
}

/** «Entrada registrada», as the canvas draws it: the map edge to edge, the time as the proof, the evidence and one wide «Listo». */
export function DoneStep({ result, qrRead, center, position, zones, onDone }: DoneStepProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const biometric = useBiometricName();
  const last = result.marks.at(-1);
  if (last === undefined) return null;
  const place = placeOf(result, center, position, zones);
  const located = position !== null && result.flag !== "no_location";
  const next = nextLine(result.next);
  const android = Platform.OS === "android";
  const page = android ? theme.surface : theme.card;

  return (
    <View style={[styles.page, { backgroundColor: page }]}>
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        {place.map !== null && position !== null ? (
          <MarkMap at={position} zone={place.map.zone} label={place.map.label} height={MAP_HEIGHT + insets.top} />
        ) : (
          <View style={{ height: insets.top + 24 }} />
        )}
        <View style={styles.body}>
          <View style={styles.title}>
            <Animated.View entering={enterPop()} style={[styles.badge, { backgroundColor: theme.primary }]}>
              <Icon name={ICONS.done} color={theme.primaryForeground} size={13} />
            </Animated.View>
            <Text accessibilityRole="header" style={[styles.titleText, { color: theme.primary }]}>{doneTitle(last.type)}</Text>
          </View>
          <Enter index={1}>
            <Text style={[styles.time, { color: theme.foreground }]}>{last.time.replace(/^0(\d)/, "$1")}</Text>
            <Text style={[styles.date, { color: theme.mutedForeground }]}>{longDate(new Date(`${last.date}T12:00:00Z`), "UTC")}</Text>
          </Enter>
          {place.line !== null ? <Enter index={2}><Text style={[styles.where, { color: theme.foreground }]}>{place.line}</Text></Enter> : null}
          {place.notice !== null ? (
            <View accessible accessibilityRole="alert" style={[styles.notice, { backgroundColor: theme.warning }]}>
              <Icon name={ICONS.pin} color={theme.warningForeground} size={16} />
              <Text style={[styles.noticeText, { color: theme.warningForeground }]}>{place.notice}</Text>
            </View>
          ) : null}
          <Enter index={3} style={styles.chips}>
            {qrRead ? <Chip icon={ICONS.qr} label="QR del centro" /> : null}
            <Chip icon={ICONS.faceid} label={biometric} />
            {located ? <Chip icon={ICONS.pin} label="Ubicación" /> : null}
          </Enter>
          <Text style={[styles.note, { color: theme.mutedForeground }]}>
            {next === null ? "" : `${next}. `}Si hay un error,{" "}
            <Text accessibilityRole="link" style={[styles.link, { color: theme.primary }]} onPress={() => {
              router.push({ pathname: "/correction", params: { start: mondayOf(last.date), date: last.date } });
            }}>pida una corrección</Text>.
          </Text>
        </View>
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: insets.bottom + 16, backgroundColor: page }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Listo"
          onPress={onDone}
          android_ripple={{ color: theme.separator }}
          style={({ pressed }) => [styles.done, { backgroundColor: theme.band, borderRadius: android ? 28 : 14 }, pressed && styles.pressed]}
        >
          <Text style={[styles.doneText, { color: theme.onBand }]}>Listo</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingBottom: 24 },
  body: { paddingHorizontal: 20, paddingTop: 20 },
  title: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  titleText: { fontSize: 15, lineHeight: 20, fontFamily: fonts.semibold },
  time: { marginTop: 4, fontSize: 72, lineHeight: 78, fontFamily: fonts.semibold, letterSpacing: -2, fontVariant: ["tabular-nums"] },
  date: { fontSize: 15, lineHeight: 20, fontFamily: fonts.regular },
  where: { marginTop: 6, fontSize: 17, lineHeight: 23, fontFamily: fonts.regular },
  notice: { marginTop: 12, flexDirection: "row", alignItems: "flex-start", gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12 },
  noticeText: { flex: 1, fontSize: 15, lineHeight: 21, fontFamily: fonts.medium },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16 },
  chipText: { fontSize: 14, fontFamily: fonts.medium },
  note: { marginTop: 16, fontSize: 15, lineHeight: 21, fontFamily: fonts.regular },
  link: { fontFamily: fonts.semibold, textDecorationLine: "underline" },
  foot: { paddingHorizontal: 20, paddingTop: 8 },
  done: { height: 56, alignItems: "center", justifyContent: "center" },
  doneText: { fontSize: 17, fontFamily: fonts.semibold },
  pressed: { opacity: 0.8 },
});
