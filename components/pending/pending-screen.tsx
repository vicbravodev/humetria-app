import { router } from "expo-router";
import { Linking, StyleSheet, Text, View } from "react-native";

import { useHome } from "../../hooks/use-home";
import { HomeHeader } from "../home/home-header";
import { useSession } from "../../hooks/use-session";
import { Badge } from "../../lib/components/Badge";
import { BodyText } from "../../lib/components/BodyText";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { Tile } from "../../lib/components/Tile";
import { pendingItems, type PendingItem } from "../../lib/pending";
import { fonts, spacing, useTheme } from "../../lib/tokens";

const ROUTES: Partial<Record<string, "/onboarding" | "/week" | "/vacations">> = {
  onboarding: "/onboarding",
  attendance: "/week",
  vacations: "/vacations",
};

const TILES: Partial<Record<string, IconName>> = { onboarding: ICONS.person, attendance: ICONS.calendar, vacations: ICONS.sun };

function open(item: PendingItem) {
  if (item.opens.in === "web") {
    void Linking.openURL(item.opens.url);
    return;
  }
  const route = ROUTES[item.key];
  if (route !== undefined) router.push(route);
}

function Row({ item, first }: { item: PendingItem; first: boolean }) {
  const theme = useTheme();
  const web = item.opens.in === "web";

  return (
    <ListRow
      first={first}
      title={item.label}
      subtitle={item.description}
      accessibilityLabel={`${item.label}, ${String(item.pending)}${web ? ", se abre en el navegador" : ""}`}
      leading={<Tile icon={TILES[item.key] ?? ICONS.document} />}
      trailing={
        <View style={styles.trailing}>
          <Badge label={String(item.pending)} tone="warning" />
          <Icon name={web ? ICONS.external : ICONS.chevron} color={theme.mutedForeground} size={16} />
        </View>
      }
      onPress={() => {
        open(item);
      }}
    />
  );
}

export default function PendingScreen() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useHome(session);

  if (data === undefined) return <LoadState error={error} onRetry={() => void refetch()} />;

  const items = pendingItems(data.sections);
  const inApp = items.filter((item) => item.opens.in === "app");
  const onWeb = items.filter((item) => item.opens.in === "web");

  return (
    <Screen top={<HomeHeader company={data.company.name} person={data.person.fullName} />} title="Pendientes" subtitle="Lo que espera su respuesta o su confirmación.">
      {items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={[styles.emptyTitle, { color: theme.foreground }]}>Nada pendiente</Text>
          <BodyText muted>Cuando algo espere su respuesta, aparecerá aquí.</BodyText>
        </View>
      ) : null}
      {inApp.length > 0 ? (
        <ListGroup>
          {inApp.map((item, index) => (
            <Row key={item.key} item={item} first={index === 0} />
          ))}
        </ListGroup>
      ) : null}
      {onWeb.length > 0 ? (
        <>
          <ListGroup title="En el navegador">
            {onWeb.map((item, index) => (
              <Row key={item.key} item={item} first={index === 0} />
            ))}
          </ListGroup>
          <BodyText muted>Estos se abren en el navegador, con su misma llave.</BodyText>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  trailing: { flexDirection: "row", alignItems: "center", gap: 6 },
  empty: { paddingVertical: spacing.xl, alignItems: "center", gap: spacing.xs },
  emptyTitle: { fontSize: 20, fontFamily: fonts.semibold },
});
