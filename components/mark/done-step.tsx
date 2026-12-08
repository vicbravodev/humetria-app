import { router } from "expo-router";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EntryFooter } from "../entry/entry-footer";
import { Button } from "../../lib/components/Button";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { Icon, ICONS } from "../../lib/components/Icon";
import { Tile } from "../../lib/components/Tile";
import { mondayOf } from "../../lib/calendar";
import { longDate } from "../../lib/day";
import { distanceLabel, drawable, nearestZone } from "../../lib/geo";
import { doneTitle, markHow, nextLine } from "../../lib/mark-messages";
import type { MarkResult, Position, Zone } from "../../lib/punch";
import { fonts, useTheme } from "../../lib/tokens";
import { MarkMap } from "./mark-map";

const FLAGS: Partial<Record<string, string>> = {
  outside_zone: "Fuera de la zona: Recursos Humanos la verá señalada",
  no_location: "Sin ubicación: Recursos Humanos la verá señalada",
  away_center: "Fuera de su centro: Recursos Humanos la verá señalada",
};

interface DoneStepProps {
  result: Extract<MarkResult, { ok: true }>;
  center: string | null;
  position: Position | null;
  zones: readonly Zone[];
  onDone: () => void;
  onWeek: () => void;
}

function Where({ center, position, zones, flag }: { center: string; position: Position | null; zones: readonly Zone[]; flag: string | null }) {
  const theme = useTheme();
  const near = position === null ? null : nearestZone(position, zones);
  const inside = flag !== "outside_zone" && flag !== "away_center";
  if (position === null) return null;
  // Always where the mark was taken; the zone's circle only when it fits beside it, else how far it is.
  if (near === null) return <MarkMap at={position} zone={null} inside={null} center={center} />;
  const far = !drawable(near);
  return (
    <>
      <MarkMap at={position} zone={far ? null : near.zone} inside={inside} center={center} {...(far ? { away: distanceLabel(near.meters) } : {})} />
      {far ? <Text style={[styles.far, { color: theme.mutedForeground }]}>{`A ${distanceLabel(near.meters)} de la zona`}</Text> : null}
    </>
  );
}

/** «Entrada registrada»: when, where on the map of the zone, how, and what comes next. */
export function DoneStep({ result, center, position, zones, onDone, onWeek }: DoneStepProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const last = result.marks.at(-1);
  if (last === undefined) return null;
  const how = markHow(result.evidence, result.flag);
  const near = position === null ? null : nearestZone(position, zones);
  const whereLine = FLAGS[result.flag ?? ""] ?? (near === null || !drawable(near) ? undefined : `A ${distanceLabel(near.meters)} del centro de la zona`);
  const next = nextLine(result.next);
  const date = longDate(new Date(`${last.date}T12:00:00Z`), "UTC");

  return (
    <View style={[styles.page, { backgroundColor: Platform.OS === "android" ? theme.surface : theme.background }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 24 }]}>
        <View style={styles.head}>
          <View style={[styles.check, { backgroundColor: theme.primary }]}>
            <Icon name={ICONS.check} color={theme.primaryForeground} size={24} />
          </View>
          <View style={styles.headText}>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.primary }]}>{doneTitle(last.type)}</Text>
            <Text style={[styles.date, { color: theme.mutedForeground }]}>{date}</Text>
          </View>
          <Text style={[styles.time, { color: theme.foreground }]}>{last.time.replace(/^0(\d)/, "$1")}</Text>
        </View>
        {center !== null ? <Where center={center} position={position} zones={zones} flag={result.flag} /> : null}
        <ListGroup>
          {center !== null ? <ListRow first title={center} {...(whereLine === undefined ? {} : { subtitle: whereLine })} leading={<Tile icon={ICONS.pin} />} /> : null}
          {how !== null ? <ListRow first={center === null} title={how} subtitle="Con su llave en este teléfono" leading={<Tile icon={ICONS.shield} />} /> : null}
          {next !== null ? <ListRow title={next} leading={<Tile icon={ICONS.clock} />} /> : null}
        </ListGroup>
        <Text style={[styles.note, { color: theme.mutedForeground }]}>
          Su registro no se puede borrar. Si hay un error,{" "}
          <Text accessibilityRole="link" style={[styles.link, { color: theme.primary }]} onPress={() => {
            router.push({ pathname: "/correction", params: { start: mondayOf(last.date), date: last.date } });
          }}>pida una corrección</Text>.
        </Text>
      </ScrollView>
      <EntryFooter>
        <Button title="Listo" onPress={onDone} />
        <Button title="Ver mi semana" kind="plain" onPress={onWeek} />
      </EntryFooter>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 16 },
  head: { flexDirection: "row", alignItems: "center", gap: 14 },
  check: { width: 44, height: 44, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  headText: { flex: 1 },
  title: { fontSize: 17, fontFamily: fonts.semibold },
  date: { fontSize: 15, fontFamily: fonts.regular },
  time: { fontSize: 44, lineHeight: 48, fontFamily: fonts.semibold, letterSpacing: -0.8, fontVariant: ["tabular-nums"] },
  note: { fontSize: 14, lineHeight: 20, fontFamily: fonts.regular, textAlign: "center" },
  link: { fontFamily: fonts.semibold },
  far: { fontSize: 15, fontFamily: fonts.regular, textAlign: "center" },
});
