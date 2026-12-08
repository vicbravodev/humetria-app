import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { EntryFooter } from "../entry/entry-footer";
import { CompanyTop } from "../home/company-top";
import { useSession } from "../../hooks/use-session";
import { useVacations } from "../../hooks/use-vacations";
import { Badge } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { fonts, spacing, useTheme } from "../../lib/tokens";
import { availableDays, balanceNote, dateSpan, LEAVE_STATUS_TONE, requestSubtitle } from "../../lib/vacation-words";
import type { Vacations } from "../../lib/vacations";

function Balance({ vacations }: { vacations: Vacations }) {
  const theme = useTheme();
  const android = Platform.OS === "android";
  const box = [styles.card, { backgroundColor: android ? theme.container : theme.card, borderRadius: android ? 16 : 26 }];
  if (vacations.periods.length === 0) {
    return (
      <View style={box}>
        <Text style={[styles.emptyTitle, { color: theme.foreground }]}>Aún no tiene días disponibles</Text>
        <Text style={[styles.note, { color: theme.mutedForeground }]}>Sus días de vacaciones aparecerán aquí en su aniversario en la empresa.</Text>
      </View>
    );
  }
  const days = availableDays(vacations);
  return (
    <View style={box}>
      <Text style={[styles.label, { color: theme.mutedForeground }]}>Días disponibles</Text>
      <Text style={[styles.kpi, { color: theme.foreground }]}>{`${String(days)} ${days === 1 ? "día" : "días"}`}</Text>
      <Text style={[styles.note, { color: theme.mutedForeground }]}>{balanceNote(vacations)}</Text>
      {vacations.advanced > 0 ? (
        <Text style={[styles.note, { color: theme.mutedForeground }]}>{`Le adelantaron ${String(vacations.advanced)} ${vacations.advanced === 1 ? "día" : "días"} de vacaciones que aún no le corresponden.`}</Text>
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
      <Screen title="Mis vacaciones" top={<CompanyTop />} onBack={() => {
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
  card: { padding: 20, gap: spacing.xs },
  label: { fontSize: 15, fontFamily: fonts.regular },
  kpi: { fontSize: 48, lineHeight: 56, fontFamily: fonts.semibold, fontVariant: ["tabular-nums"] },
  note: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular },
  emptyTitle: { fontSize: 17, fontFamily: fonts.semibold },
  requests: { gap: spacing.sm },
  trailing: { flexDirection: "row", alignItems: "center", gap: 6 },
});
