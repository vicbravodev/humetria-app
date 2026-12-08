import { router } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useHome } from "../../hooks/use-home";
import { AppearanceRow } from "./appearance-row";
import { ArrivalSwitch } from "./arrival-switch";
import { LiveDaySwitch } from "./live-day-switch";
import { useSession } from "../../hooks/use-session";
import { removePhone, signOut } from "../../lib/account";
import { APP_VERSION } from "../../lib/api";
import { forgetDevice } from "../../lib/auth";
import { Logo } from "../entry/brand";
import { LogoChip } from "../home/logo-chip";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Tile } from "../../lib/components/Tile";
import { Screen } from "../../lib/components/Screen";
import { errorMessage } from "../../lib/error-messages";
import { initials } from "../../lib/initials";
import { fonts, MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";

interface ActionProps {
  title: string;
  subtitle?: string;
  icon: IconName;
  danger?: boolean;
  first?: boolean;
  onPress: () => void;
}

function Action({ title, subtitle, icon, danger = false, first = false, onPress }: ActionProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={[styles.action, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}
    >
      <View style={[styles.tile, { backgroundColor: danger ? theme.dangerBackground : theme.accent }]}>
        <Icon name={icon} color={danger ? theme.danger : theme.primary} size={18} />
      </View>
      <View style={styles.actionBody}>
        <Text style={[styles.actionText, { color: danger ? theme.danger : theme.foreground }]}>{title}</Text>
        {subtitle !== undefined ? <Text style={[styles.actionSub, { color: theme.mutedForeground }]}>{subtitle}</Text> : null}
      </View>
    </Pressable>
  );
}

export default function AccountScreen() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const setSession = useSession((state) => state.setSession);
  const clearSession = useSession((state) => state.clearSession);
  const { data, error, refetch } = useHome(session);
  const [failure, setFailure] = useState<unknown>(null);

  if (data === undefined || session === null) return <LoadState error={error} onRetry={() => void refetch()} />;
  const current = session;

  async function leave() {
    await signOut(current);
    await clearSession();
  }

  async function remove() {
    setFailure(null);
    try {
      await removePhone(current, setSession);
    } catch (refusal) {
      setFailure(refusal);
      return;
    }
    await forgetDevice();
    await clearSession();
  }

  function confirmRemove() {
    Alert.alert(
      "¿Quitar este teléfono?",
      "Ya no podrá marcar ni firmar con él. Para volver a usarlo necesitará una invitación nueva de Recursos Humanos.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Quitar", style: "destructive", onPress: () => void remove() },
      ],
    );
  }

  return (
    <Screen title="Cuenta" top={<LogoChip company={data.company} tint={theme.band} onTint={theme.onBand} outlined />}>
      <ListGroup>
        <ListRow
          first
          title={data.person.fullName}
          subtitle={data.day?.center == null ? data.company.name : `${data.company.name} · ${data.day.center}`}
          leading={
            <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
              <Text style={[styles.initials, { color: theme.primary }]}>{initials(data.person.fullName)}</Text>
            </View>
          }
        />
      </ListGroup>
      <ListGroup title="Avisos">
        <ArrivalSwitch session={current} />
        <LiveDaySwitch />
      </ListGroup>
      <ListGroup>
        <ListRow
          first
          title="Mis avisos"
          subtitle="También por WhatsApp"
          leading={<Tile icon={ICONS.bell} />}
          trailing={<Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />}
          onPress={() => {
            router.push("/notices");
          }}
        />
        <ListRow
          title="Mis firmas"
          subtitle="Actas, marcas y correcciones"
          leading={<Tile icon={ICONS.signature} />}
          trailing={<Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />}
          onPress={() => {
            router.push("/signatures");
          }}
        />
        <AppearanceRow />
      </ListGroup>
      <ListGroup title="Este teléfono">
        <Action first title="Salir" subtitle="Su llave sigue en este teléfono" icon={ICONS.exit} onPress={() => void leave()} />
        <Action title="Quitar este teléfono" subtitle="Necesitará otra invitación" icon={ICONS.key} danger onPress={confirmRemove} />
      </ListGroup>
      {failure !== null ? <Text style={[styles.failure, { color: theme.danger }]}>{errorMessage(failure)}</Text> : null}
      <View style={styles.brand}>
        <Logo width={84} />
        <Text style={[styles.version, { color: theme.mutedForeground }]}>
          {`Versión ${APP_VERSION}${Platform.OS === "ios" ? " para iPhone" : " para Android"}`}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  initials: { fontSize: 17, fontFamily: fonts.semibold },
  action: { minHeight: MIN_TOUCH_TARGET + 8, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  tile: { width: 34, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  actionBody: { flex: 1, gap: 2 },
  actionText: { fontSize: 17, fontFamily: fonts.regular },
  actionSub: { fontSize: 14, fontFamily: fonts.regular },
  brand: { alignItems: "center", gap: 4, opacity: 0.8 },
  version: { fontSize: 13, fontFamily: fonts.regular },
  failure: { fontSize: 15, fontFamily: fonts.regular },
});
