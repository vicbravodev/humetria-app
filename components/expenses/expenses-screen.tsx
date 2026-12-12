import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { EntryFooter } from "../entry/entry-footer";
import { useExpenses } from "../../hooks/use-expenses";
import { useSession } from "../../hooks/use-session";
import { Badge } from "../../lib/components/Badge";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { Screen } from "../../lib/components/Screen";
import { attentionLine, EXPENSE_STATUS_TONE, rowSubtitle } from "../../lib/expense-words";
import type { Expenses } from "../../lib/expenses";
import { spacing, useTheme } from "../../lib/tokens";

export const ON_THE_PORTAL = "Anticipos, su comprobación y los comprobantes rechazados se atienden en el portal web de Humetría.";

function teamWords(count: number): string {
  return count === 1
    ? "1 solicitud de su equipo espera su respuesta. Respóndala en el portal web de Humetría."
    : `${String(count)} solicitudes de su equipo esperan su respuesta. Respóndalas en el portal web de Humetría.`;
}

/** What waits for the person (an advance to prove, a receipt to replace…): named here, resolved on the web portal. */
function Attention({ expenses }: { expenses: Expenses }) {
  const theme = useTheme();
  if (expenses.attention.length === 0) return null;
  return (
    <Note kind="warn">
      <View style={styles.attention}>
        <Text style={[styles.attentionTitle, { color: theme.warn }]}>Lo que espera de usted</Text>
        {expenses.attention.map((item) => (
          <Text key={`${item.kind}-${item.id}`} style={[styles.attentionLine, { color: theme.warn }]}>{attentionLine(item)}</Text>
        ))}
        <Text style={[styles.attentionLine, { color: theme.warn }]}>Continúe en el portal web de Humetría.</Text>
      </View>
    </Note>
  );
}

function Requests({ expenses, onPage }: { expenses: Expenses; onPage: (page: number) => void }) {
  const theme = useTheme();
  const { data, page, lastPage } = expenses.requests;
  if (data.length === 0) return <Text style={[styles.empty, { color: theme.ink2 }]}>Aún no tiene solicitudes de gastos.</Text>;
  return (
    <View style={styles.requests}>
      <ListGroup title="Sus solicitudes">
        {data.map((row, index) => {
          const subtitle = rowSubtitle(row);
          return (
            <ListRow
              key={row.id}
              first={index === 0}
              title={row.reason}
              subtitle={subtitle}
              accessibilityLabel={`${row.reason}, ${subtitle}, ${row.statusLabel}`}
              trailing={
                <View style={styles.trailing}>
                  <Badge label={row.statusLabel} tone={EXPENSE_STATUS_TONE[row.status] ?? "muted"} />
                  <Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />
                </View>
              }
              onPress={() => {
                router.push({ pathname: "/expenses/[id]", params: { id: row.id } });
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

/**
 * «Mis gastos»: the person's own requests and «Pedir reembolso». Advances, proving them, rejected receipts and the team's
 * requests stay on the web portal, and the page says so.
 */
export default function ExpensesScreen() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useExpenses(session, page);
  const back = () => {
    router.back();
  };

  if (session === null || data === undefined) {
    return (
      <LoadState
        error={error}
        onRetry={() => void refetch()}
        onBack={back}
        absent={{ title: "Gastos ya no está disponible", detail: "Su empresa ya no ofrece Gastos en la app. Si cree que es un error, avise a Recursos Humanos." }}
      />
    );
  }
  return (
    <View style={styles.page}>
      <Screen title="Mis gastos" onBack={back} onRefresh={refetch}>
        {data.teamPending > 0 ? <Note kind="info">{teamWords(data.teamPending)}</Note> : null}
        {data.canAsk ? null : <Note kind="info">Pedir un reembolso nuevo no está disponible en su centro de trabajo. Aquí sigue viendo lo que ya pidió.</Note>}
        <Attention expenses={data} />
        <Requests expenses={data} onPage={setPage} />
        <Text style={[styles.portal, { color: theme.ink2 }]}>{ON_THE_PORTAL}</Text>
      </Screen>
      {data.canAsk ? (
        <View style={[styles.footer, { backgroundColor: Platform.OS === "android" ? theme.surface : theme.background, borderTopColor: theme.separator }]}>
          <EntryFooter>
            <Button title="Pedir reembolso" onPress={() => {
              router.push("/expenses/new");
            }} />
          </EntryFooter>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth },
  requests: { gap: spacing.sm },
  trailing: { flexDirection: "row", alignItems: "center", gap: 6 },
  empty: { fontSize: 16, lineHeight: 22, textAlign: "center", marginVertical: spacing.lg },
  portal: { fontSize: 14, lineHeight: 19, marginHorizontal: spacing.md },
  attention: { gap: 4 },
  attentionTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  attentionLine: { fontSize: 15, lineHeight: 20 },
});
