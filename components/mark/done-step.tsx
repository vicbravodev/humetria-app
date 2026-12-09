import { router } from "expo-router";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useBiometricName } from "../../hooks/use-biometric-name";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import { Enter } from "../../lib/components/Motion";
import { Note } from "../../lib/components/Note";
import { Stamp } from "../../lib/components/Stamp";
import { mondayOf } from "../../lib/calendar";
import { biometricKind } from "../../lib/evidence-words";
import { clock, durationLabel } from "../../lib/day";
import { distanceLabel, drawable, nearestZone } from "../../lib/geo";
import { doneTitle, nextLine } from "../../lib/mark-messages";
import type { MarkResult, Position, PunchMark, Zone } from "../../lib/punch";
import { radius, type, useTheme } from "../../lib/tokens";
import { MarkMap } from "./mark-map";

/** The map in its card, under the stamp. */
const MAP_HEIGHT = 168;

interface DoneStepProps {
  result: Extract<MarkResult, { ok: true }>;
  /** The mark read the center's QR. */
  qrRead: boolean;
  center: string | null;
  company: string;
  position: Position | null;
  zones: readonly Zone[];
  /** How long the lunch lasts, where RH set it: said after «Salir a comer». */
  lunchMinutes: number | null;
  onDone: () => void;
}

interface Place {
  /** The words under the map: where, when it was inside or there is no zone. */
  line: string | null;
  /** The one amber notice when RH will see the mark flagged. */
  notice: string | null;
  /** The chip of the location on the band. */
  chip: { icon: IconName; label: string } | null;
  map: { zone: Zone | null; label: string } | null;
}

const KEY_ICONS = { face: ICONS.faceid, finger: ICONS.fingerprint, code: ICONS.pinCode };

const FLAGGED_CHIP = { icon: ICONS.warn, label: "Fuera de la zona" };

/** Where the mark was taken, said once: the map draws it, the line or the amber notice says it, the chip sums it up. */
function placeOf(result: DoneStepProps["result"], center: string | null, position: Position | null, zones: readonly Zone[]): Place {
  const near = position === null ? null : nearestZone(position, zones);
  const outside = result.flag === "outside_zone" || result.flag === "away_center";
  const counts = "Su marca cuenta, y Recursos Humanos la verá señalada.";
  const notice = result.flag === "no_location"
    ? `Marcó sin ubicación. ${counts}`
    : !outside ? null
      : result.flag === "away_center"
        ? `Marcó fuera de su centro${near === null ? "" : `, a ${distanceLabel(near.meters)}`}. ${counts}`
        : `Marcó ${near === null ? "fuera" : `a ${distanceLabel(near.meters)}`} de la zona. ${counts}`;
  const chip = result.flag === "no_location" ? { icon: ICONS.warn, label: "Sin ubicación" }
    : outside ? (result.flag === "away_center" ? { icon: ICONS.warn, label: "Fuera de su centro" } : FLAGGED_CHIP)
      : position !== null && near?.inside === true ? { icon: ICONS.pin, label: "En la zona" } : null;
  if (center === null || position === null) return { line: center, notice, chip, map: null };
  if (near === null) return { line: center, notice, chip, map: { zone: null, label: "Mapa: donde marcó" } };
  // A zone too far to share the map with the mark: the map frames the mark alone, the notice says how far.
  const fits = drawable(near);
  const label = fits ? `Mapa: marcó ${outside ? "fuera" : "dentro"} de la zona de ${center}` : `Mapa: marcó a ${distanceLabel(near.meters)} de la zona de ${center}`;
  const line = outside ? null : fits ? `${center}, a ${distanceLabel(near.meters)} del centro de la zona.` : center;
  return { line, notice, chip, map: { zone: fits ? near.zone : null, label } };
}

const NAMES: Record<PunchMark["type"], string> = { start: "Entrada", break_start: "Salida a comer", break_end: "Regreso", end: "Salida" };
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «9 dic 2026», from the mark's local date. */
function stampDate(date: string): string {
  const [year, month, day] = date.split("-").map((part) => Number.parseInt(part, 10));
  return `${String(day ?? "")} ${MONTHS[(month ?? 1) - 1] ?? ""} ${String(year ?? "")}`;
}

function Chip({ icon, label }: { icon: IconName; label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: theme.bandTrack }]}>
      <Icon name={icon} color={theme.onBand} size={16} />
      <Text style={[styles.chipText, { color: theme.onBand }]}>{label}</Text>
    </View>
  );
}

/** «Salida a comer registrada», as the canvas draws it: the stamp on the company's band, the evidence in chips, the map in its card. */
export function DoneStep({ result, qrRead, center, company, position, zones, lunchMinutes, onDone }: DoneStepProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const biometric = useBiometricName();
  const last = result.marks.at(-1);
  if (last === undefined) return null;
  const place = placeOf(result, center, position, zones);
  const flagged = place.notice !== null;
  const done = doneTitle(last.type);
  const title = flagged ? `${done} y ${done.endsWith("registrada") ? "señalada" : "señalado"}` : done;
  const name = NAMES[last.type];
  const date = stampDate(last.date);
  const time = clock(last.time);
  const lunch = last.type === "break_start" && lunchMinutes !== null && lunchMinutes > 0 ? ` Su comida es de ${durationLabel(lunchMinutes)}.` : "";
  const next = nextLine(result.next, last.type);
  const android = Platform.OS === "android";

  return (
    <View style={[styles.page, { backgroundColor: theme.page }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 96 }} bounces={false}>
        <View style={[styles.band, { backgroundColor: theme.band, paddingTop: insets.top + 20 }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.onBand }]}>{title}</Text>
          <Stamp
            time={time}
            top={`${name}${flagged ? ` · ${last.type === "break_end" ? "señalado" : "señalada"}` : ""}`.toUpperCase()}
            bottom={`${company} · ${date}`.toUpperCase()}
            ink={theme.onBand}
            size={224}
            flagged={flagged}
            label={`Sello: ${name}, ${time}, ${company}, ${date}`}
          />
          <Enter index={2} style={styles.chips}>
            {qrRead ? <Chip icon={ICONS.qr} label="QR del centro" /> : null}
            <Chip icon={KEY_ICONS[biometricKind(biometric)]} label={biometric} />
            {place.chip === null ? null : <Chip icon={place.chip.icon} label={place.chip.label} />}
          </Enter>
        </View>
        <Enter index={3} style={[styles.card, { backgroundColor: theme.card, borderRadius: radius.group }, theme.dark ? null : styles.shadow]}>
          {place.map !== null && position !== null ? (
            <View style={[styles.map, { borderRadius: radius.cell }]}>
              <MarkMap at={position} zone={place.map.zone} label={place.map.label} height={MAP_HEIGHT} />
            </View>
          ) : null}
          {place.line !== null ? <Text style={[styles.line, { color: theme.ink2 }]}>{place.line}</Text> : null}
          {place.notice !== null ? <Note kind="warn">{place.notice}</Note> : null}
          <Text style={[styles.line, { color: theme.ink2 }]}>
            {next === null ? "" : `${next}.${lunch} `}¿Algo está mal?{" "}
            <Text accessibilityRole="link" style={[styles.link, { color: theme.acc }]} onPress={() => {
              router.push({ pathname: "/correction", params: { start: mondayOf(last.date), date: last.date } });
            }}>Pida una corrección</Text>.
          </Text>
        </Enter>
      </ScrollView>
      <View style={[styles.foot, { bottom: insets.bottom + (android ? 16 : 8), left: android ? 16 : 20, right: android ? 16 : 20 }]}>
        <Button title="Listo" onPress={onDone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  band: { alignItems: "center", gap: 18, paddingHorizontal: 20, paddingBottom: 60 },
  title: { ...type.headline, textAlign: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16 },
  chipText: { ...type.subhead, fontWeight: "500" },
  card: { marginTop: -36, marginHorizontal: 16, padding: 14, gap: 12 },
  shadow: { shadowColor: "#000", shadowOpacity: 0.1, shadowRadius: 15, shadowOffset: { width: 0, height: 10 }, elevation: 4 },
  map: { overflow: "hidden" },
  line: { ...type.body, fontSize: 15, lineHeight: 20 },
  link: { fontWeight: "600" },
  foot: { position: "absolute" },
});
