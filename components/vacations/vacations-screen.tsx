import { router } from "expo-router";
import { useState } from "react";
import Svg, { Path } from "react-native-svg";
import { Platform, StyleSheet, Text, View } from "react-native";

import { EntryFooter } from "../entry/entry-footer";
import { useSession } from "../../hooks/use-session";
import { useVacations } from "../../hooks/use-vacations";
import { Badge } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { fonts, radius, spacing, useTheme } from "../../lib/tokens";
import { balanceNote, dayChips, type DayChips, dateSpan, LEAVE_STATUS_TONE, requestSubtitle } from "../../lib/vacation-words";
import type { Vacations } from "../../lib/vacations";

const ANDROID = Platform.OS === "android";

/** One chip per day: filled when free, striped and outlined while it waits for an answer. */
function Chip({ waiting }: { waiting: boolean }) {
  const theme = useTheme();
  if (!waiting) return <View style={[styles.chip, { backgroundColor: theme.acc }]} />;
  return (
    <View style={[styles.chip, { backgroundColor: theme.card, borderColor: theme.acc, borderWidth: 1.5, overflow: "hidden" }]}>
      <Svg width="100%" height="100%">
        {/* Diagonal stripes as lines (the chip clips them): a rotated SVG pattern came out as dots on iPhone. */}
        {Array.from({ length: 12 }, (_, index) => (
          <Path key={String(index)} d={`M${String(index * 6 - 40)} 40L${String(index * 6)} 0`} stroke={theme.soft} strokeWidth={3} />
        ))}
      </Svg>
    </View>
  );
}

/** The chips draw up to this many days; past it, two bars in the same proportion (a long-serving person). */
const MAX_CHIPS = 40;

function Chips({ chips }: { chips: DayChips }) {
  const theme = useTheme();
  if (chips.total === 0) return null;
  const many = chips.total > MAX_CHIPS;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={chips.label} style={styles.chips}>
      {many ? (
        <>
          {chips.free > 0 ? <View style={[styles.chip, { flex: chips.free, backgroundColor: theme.acc }]} /> : null}
          {chips.waiting > 0 ? <View style={{ flex: chips.waiting, flexDirection: "row" }}><Chip waiting /></View> : null}
        </>
      ) : (
        Array.from({ length: chips.total }, (_, index) => <Chip key={index} waiting={index >= chips.free} />)
      )}
    </View>
  );
}

function Legend({ chips }: { chips: DayChips }) {
  const theme = useTheme();
  if (chips.total === 0) return null;
  return (
    <View style={styles.legend} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={styles.legendItem}>
        <View style={[styles.swatch, { backgroundColor: theme.acc }]} />
        <Text style={[styles.legendText, { color: theme.ink2 }]}>{chips.free === 1 ? "1 libre" : `${String(chips.free)} libres`}</Text>
      </View>
      {chips.waiting > 0 ? (
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: theme.soft, borderColor: theme.acc, borderWidth: 1.5 }]} />
          <Text style={[styles.legendText, { color: theme.ink2 }]}>{`${String(chips.waiting)} en espera`}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Balance({ vacations }: { vacations: Vacations }) {
  const theme = useTheme();
  const box = [styles.card, { backgroundColor: theme.card, borderRadius: ANDROID ? 20 : radius.card }];
  if (vacations.periods.length === 0) {
    return (
      <View style={box}>
        <Text style={[styles.emptyTitle, { color: theme.ink }]}>Aún no tiene días disponibles</Text>
        <Text style={[styles.note, { color: theme.ink2 }]}>Sus días de vacaciones aparecerán aquí en su aniversario en la empresa.</Text>
      </View>
    );
  }
  const chips = dayChips(vacations);
  return (
    <View style={box}>
      <View style={styles.total} accessible accessibilityLabel={`${String(chips.total)} ${chips.total === 1 ? "día" : "días"} de vacaciones`}>
        <Text style={[styles.kpi, { color: theme.ink }]}>{String(chips.total)}</Text>
        <Text style={[styles.kpiWords, { color: theme.ink }]}>{chips.total === 1 ? "día de vacaciones" : "días de vacaciones"}</Text>
      </View>
      <Chips chips={chips} />
      <Legend chips={chips} />
      <Text style={[styles.note, { color: theme.ink2 }]}>{balanceNote(vacations)}</Text>
      {vacations.advanced > 0 ? (
        <Text style={[styles.note, { color: theme.ink2 }]}>{`Le adelantaron ${String(vacations.advanced)} ${vacations.advanced === 1 ? "día" : "días"} de vacaciones que aún no le corresponden.`}</Text>
      ) : null}
    </View>
  );
}

function Requests({ vacations, onPage }: { vacations: Vacations; onPage: (page: number) => void }) {
  const theme = useTheme();
  const { data, page, lastPage } = vacations.requests;
  if (data.length === 0) return null;
  return (
    <View style={styles.requests}>
      <ListGroup title="Sus solicitudes">
        {data.map((request, index) => {
          const dates = dateSpan(request.startsOn, request.endsOn);
          const subtitle = requestSubtitle(request);
          return (
            <ListRow
              key={request.id}
              first={index === 0}
              title={dates}
              subtitle={subtitle}
              accessibilityLabel={`${dates}, ${subtitle}, ${request.statusLabel}`}
              trailing={
                <View style={styles.trailing}>
                  <Badge label={request.statusLabel} tone={LEAVE_STATUS_TONE[request.status] ?? "muted"} />
                  <Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />
                </View>
              }
              onPress={() => {
                router.push({ pathname: "/vacations/[id]", params: { id: request.id, page: String(page) } });
              }}
            />
          );
        })}
      </ListGroup>
      {page > 1 ? <Button kind="plain" title="Ver más recientes" onPress={() => {
        onPage(page - 1);
      }} /> : null}
      {page < lastPage ? <Button kind="plain" title="Ver más antiguas" onPress={() => {
        onPage(page + 1);
      }} /> : null}
    </View>
  );
}

/** «Mis vacaciones»: the days available, the requests and «Pedir días». Only days and dates, never amounts. */
export default function VacationsScreen() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useVacations(session, page);

  if (session === null || data === undefined) return <LoadState error={error} onRetry={() => void refetch()} />;
  // «Pedir días» stays at the bottom, where the thumb reaches, as the canvas draws it.
  return (
    <View style={styles.page}>
      <Screen title="Vacaciones" onBack={() => {
        router.back();
      }}>
        <Balance vacations={data} />
        <Requests vacations={data} onPage={setPage} />
      </Screen>
      <View style={[styles.footer, { backgroundColor: Platform.OS === "android" ? theme.surface : theme.background, borderTopColor: theme.separator }]}>
        <EntryFooter>
          <Button title="Pedir días" onPress={() => {
            router.push("/vacations/request");
          }} />
        </EntryFooter>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth },
  card: { padding: 16 },
  total: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  kpi: { fontFamily: fonts.extrabold, fontSize: 44, lineHeight: 48, letterSpacing: -1, fontVariant: ["tabular-nums"] },
  kpiWords: { fontSize: 17, lineHeight: 22, fontWeight: "500" },
  chips: { flexDirection: "row", gap: 3, marginTop: 12, height: 22 },
  chip: { flex: 1, height: 22, borderRadius: 5 },
  legend: { flexDirection: "row", gap: 16, marginTop: 10 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  legendText: { fontSize: 13, lineHeight: 18 },
  note: { marginTop: 10, fontSize: 14, lineHeight: 19 },
  emptyTitle: { fontSize: 17, fontWeight: "600" },
  requests: { gap: spacing.sm },
  trailing: { flexDirection: "row", alignItems: "center", gap: 6 },
});
