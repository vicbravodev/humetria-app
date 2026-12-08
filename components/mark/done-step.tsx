import { router } from "expo-router";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useBiometricName } from "../../hooks/use-biometric-name";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import { mondayOf } from "../../lib/calendar";
import { longDate } from "../../lib/day";
import { distanceLabel, drawable, nearestZone } from "../../lib/geo";
import { doneTitle, nextLine } from "../../lib/mark-messages";
import type { MarkResult, Position, Zone } from "../../lib/punch";
import { fonts, MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";
import { MarkMap } from "./mark-map";

const FLAGS: Partial<Record<string, string>> = {
  outside_zone: "Fuera de la zona: Recursos Humanos la verá señalada",
  no_location: "Sin ubicación: Recursos Humanos la verá señalada",
  away_center: "Fuera de su centro: Recursos Humanos la verá señalada",
};

interface DoneStepProps {
  result: Extract<MarkResult, { ok: true }>;
  /** The mark read the center's QR. */
  qrRead: boolean;
  center: string | null;
  position: Position | null;
  zones: readonly Zone[];
  onDone: () => void;
  onWeek: () => void;
}

function Where({ center, position, zones, flag }: { center: string; position: Position | null; zones: readonly Zone[]; flag: string | null }) {
  const near = position === null ? null : nearestZone(position, zones);
  const inside = flag !== "outside_zone" && flag !== "away_center";
  if (position === null) return null;
  if (near === null) return <MarkMap at={position} zone={null} inside={null} center={center} />;
  // Outside, a trip: from where the mark was taken to the zone, with how far it is.
  const distance = inside ? {} : { distance: `A ${distanceLabel(near.meters)} de la zona` };
  const away = drawable(near) ? {} : { away: distanceLabel(near.meters) };
  return <MarkMap at={position} zone={near.zone} inside={inside} center={center} {...distance} {...away} />;
}

/** The way out on top, as each system does it: «Listo» at the right of a bar on iPhone, a cross at the left on Android. */
function TopBar({ onDone }: { onDone: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const android = Platform.OS === "android";
  return (
    <View style={[styles.bar, { paddingTop: insets.top + (android ? 4 : 8), justifyContent: android ? "flex-start" : "flex-end", backgroundColor: android ? theme.surface : theme.card }]}>
      {android ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Listo" onPress={onDone} style={styles.close}>
          <Icon name={ICONS.close} color={theme.foreground} size={24} />
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Listo" onPress={onDone} hitSlop={8} style={styles.done}>
          <Text style={[styles.doneText, { color: theme.primary }]}>Listo</Text>
        </Pressable>
      )}
    </View>
  );
}

function Chip({ icon, label }: { icon: IconName; label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: theme.accent }]}>
      <Icon name={icon} color={theme.primary} size={15} />
      <Text style={[styles.chipText, { color: theme.primary }]}>{label}</Text>
    </View>
  );
}

/** «Entrada registrada»: the time is the proof; where on the map, with what in the company's color, and what comes next. */
export function DoneStep({ result, qrRead, center, position, zones, onDone, onWeek }: DoneStepProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const biometric = useBiometricName();
  const last = result.marks.at(-1);
  if (last === undefined) return null;
  const near = position === null ? null : nearestZone(position, zones);
  const flagLine = FLAGS[result.flag ?? ""];
  const whereLine = flagLine ?? (center === null ? null : near === null || !drawable(near) ? center : `${center}, a ${distanceLabel(near.meters)} del centro de la zona.`);
  const located = position !== null && result.flag !== "no_location";
  const next = nextLine(result.next);
  const android = Platform.OS === "android";

  return (
    <View style={[styles.page, { backgroundColor: android ? theme.surface : theme.card }]}>
      <TopBar onDone={onDone} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        {center !== null ? <Where center={center} position={position} zones={zones} flag={result.flag} /> : null}
        <View style={styles.body}>
          <View style={styles.title}>
            <Icon name={ICONS.check} color={theme.primary} size={20} />
            <Text accessibilityRole="header" style={[styles.titleText, { color: theme.primary }]}>{doneTitle(last.type)}</Text>
          </View>
          <View>
            <Text style={[styles.time, { color: theme.foreground }]}>{last.time.replace(/^0(\d)/, "$1")}</Text>
            <Text style={[styles.date, { color: theme.mutedForeground }]}>{longDate(new Date(`${last.date}T12:00:00Z`), "UTC")}</Text>
          </View>
          {whereLine !== null ? <Text style={[styles.where, { color: theme.foreground }]}>{whereLine}</Text> : null}
          <View style={styles.chips}>
            {qrRead ? <Chip icon={ICONS.qr} label="QR del centro" /> : null}
            <Chip icon={ICONS.faceid} label={biometric} />
            {located ? <Chip icon={ICONS.pin} label="Ubicación" /> : null}
          </View>
          {next !== null ? <Text style={[styles.next, { color: theme.foreground }]}>{next}</Text> : null}
          <Text style={[styles.note, { color: theme.mutedForeground }]}>
            Su registro no se puede borrar. Si hay un error,{" "}
            <Text accessibilityRole="link" style={[styles.link, { color: theme.primary }]} onPress={() => {
              router.push({ pathname: "/correction", params: { start: mondayOf(last.date), date: last.date } });
            }}>pida una corrección</Text>.
          </Text>
          <Button title="Ver mi semana" kind="plain" onPress={onWeek} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: { flexDirection: "row", paddingHorizontal: 12, paddingBottom: 4 },
  close: { width: MIN_TOUCH_TARGET + 4, height: MIN_TOUCH_TARGET + 4, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  done: { minHeight: MIN_TOUCH_TARGET, justifyContent: "center", paddingHorizontal: 8 },
  doneText: { fontSize: 17, fontFamily: fonts.semibold },
  content: { gap: 16 },
  body: { paddingHorizontal: 20, gap: 10 },
  title: { flexDirection: "row", alignItems: "center", gap: 6 },
  titleText: { fontSize: 15, fontFamily: fonts.semibold },
  time: { fontSize: 64, lineHeight: 70, fontFamily: fonts.semibold, letterSpacing: -1.5, fontVariant: ["tabular-nums"] },
  date: { fontSize: 15, fontFamily: fonts.regular },
  where: { fontSize: 17, lineHeight: 23, fontFamily: fonts.regular },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32, paddingHorizontal: 12, borderRadius: 999 },
  chipText: { fontSize: 15, fontFamily: fonts.medium },
  next: { fontSize: 17, lineHeight: 23, fontFamily: fonts.regular, marginTop: 8 },
  note: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular, marginTop: 8 },
  link: { fontFamily: fonts.semibold, textDecorationLine: "underline" },
});
