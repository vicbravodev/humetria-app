import { router } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { forgetExpenses, waitingCount } from "../../hooks/use-expense-queue";
import { useHomeCopy } from "../../hooks/use-expenses";
import { useHome } from "../../hooks/use-home";
import { AppearanceRow } from "./appearance-row";
import { ArrivalSwitch } from "./arrival-switch";
import { LiveDaySwitch } from "./live-day-switch";
import { ReminderSwitch } from "./reminder-switch";
import { useSession } from "../../hooks/use-session";
import { removePhone, signOut } from "../../lib/account";
import { APP_VERSION } from "../../lib/api";
import { forgetDevice } from "../../lib/auth";
import { currentLaunch, runningUpdate } from "../../lib/fresh-update";
import { useBiometricName } from "../../hooks/use-biometric-name";
import { useKeyPlace } from "../../hooks/use-key-place";
import { Dialog } from "../../lib/components/Dialog";
import { biometricKind } from "../../lib/evidence-words";
import { BadgeCard } from "./badge-card";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Tile } from "../../lib/components/Tile";
import { Screen } from "../../lib/components/Screen";
import { errorMessage } from "../../lib/error-messages";
import { unsentOnRemoval } from "../../lib/expense-words";
import { MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";

/** The store version, and when the update over the air it runs was published, if it runs one. */
function versionLine(android: boolean): string {
  const update = runningUpdate(currentLaunch());
  const version = `Versión ${APP_VERSION}${android ? " para Android" : " para iPhone"}`;
  return update === "" ? version : `${version} · ${update}`;
}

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
      <View style={[styles.tile, { backgroundColor: danger ? theme.dangerBg : theme.soft }]}>
        <Icon name={icon} color={danger ? theme.danger : theme.onSoft} size={18} />
      </View>
      <View style={styles.actionBody}>
        <Text style={[styles.actionText, { color: danger ? theme.danger : theme.ink }]}>{title}</Text>
        {subtitle !== undefined ? <Text style={[styles.actionSub, { color: theme.ink2 }]}>{subtitle}</Text> : null}
      </View>
    </Pressable>
  );
}

type Asking = "leave" | "remove" | null;

/** Humetría's h, small, over the version: the app's maker at the end of the page. */
function Mark({ color }: { color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 64 64">
      <Path d="M14 6v52M14 38c0-18 36-18 36 0v20" fill="none" stroke={color} strokeWidth={9} strokeLinecap="round" />
      <Circle cx={32} cy={50} r={6} fill={color} />
    </Svg>
  );
}

export default function AccountScreen() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const setSession = useSession((state) => state.setSession);
  const clearSession = useSession((state) => state.clearSession);
  const { data, error, failureReason, refetch } = useHome(session);
  // With no signal, the last copy of the start: «Mis gastos» stays reachable to keep an expense («Por subir»).
  const copy = useHomeCopy(session, data, error ?? failureReason);
  const keyPlace = useKeyPlace();
  const opens = useBiometricName();
  const [failure, setFailure] = useState<unknown>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [unsent, setUnsent] = useState(0);

  const home = data ?? copy;
  if (home === null || session === null) return <LoadState error={error} onRetry={() => void refetch()} />;
  const current = session;
  const android = Platform.OS === "android";

  async function leave() {
    setAsking(null);
    await signOut(current);
    await clearSession();
  }

  async function remove() {
    setAsking(null);
    setFailure(null);
    try {
      await removePhone(current, setSession);
    } catch (refusal) {
      setFailure(refusal);
      return;
    }
    // Before the key goes: the expenses that did not go up are this key's.
    await forgetExpenses(current.slug).catch(() => undefined);
    await forgetDevice();
    await clearSession();
  }

  const back = android ? "su huella o su PIN" : biometricKind(opens) === "code" ? "el código de su teléfono" : `solo ${opens}`;

  return (
    <View style={styles.page}>
      <Screen title="Cuenta" titleHidden>
        <BadgeCard company={home.company} fullName={home.person.fullName} place={data?.day?.center ?? home.company.name} keyPlace={keyPlace} />
        <ListGroup title="Avisos">
          <ArrivalSwitch session={current} />
          <ReminderSwitch />
          <LiveDaySwitch />
        </ListGroup>
        <ListGroup>
          <ListRow
            first
            title="Mis avisos"
            subtitle="También por WhatsApp"
            leading={<Tile icon={ICONS.bell} />}
            trailing={<Icon name={ICONS.chevron} color={theme.ink3} size={16} />}
            onPress={() => {
              router.push("/notices");
            }}
          />
          <ListRow
            title="Mis firmas"
            subtitle="Actas, marcas y correcciones"
            leading={<Tile icon={ICONS.signature} />}
            trailing={<Icon name={ICONS.chevron} color={theme.ink3} size={16} />}
            onPress={() => {
              router.push("/signatures");
            }}
          />
          {home.sections.some((section) => section.key === "expenses") ? (
            // The app's own label: the server's names the team's requests for a manager («Gastos de mi equipo»).
            <ListRow
              title="Mis gastos"
              subtitle="Reembolsos y sus comprobantes"
              leading={<Tile icon={ICONS.receipt} />}
              trailing={<Icon name={ICONS.chevron} color={theme.ink3} size={16} />}
              onPress={() => {
                router.push("/expenses");
              }}
            />
          ) : null}
          <AppearanceRow />
        </ListGroup>
        <ListGroup title="Este teléfono">
          <Action first title="Salir" subtitle="Su llave se queda en este teléfono" icon={ICONS.exit} onPress={() => { setAsking("leave"); }} />
          <Action
            title="Quitar este teléfono"
            subtitle="Necesitará otra invitación"
            icon={ICONS.key}
            danger
            onPress={() => {
              void waitingCount(current.slug)
                .catch(() => 0)
                .then((count) => {
                  setUnsent(count);
                  setAsking("remove");
                });
            }}
          />
        </ListGroup>
        {failure !== null ? <Text accessibilityRole="alert" style={[styles.failure, { color: theme.danger }]}>{errorMessage(failure)}</Text> : null}
        <View style={styles.brand}>
          <Mark color={theme.ink2} />
          <Text style={[styles.version, { color: theme.ink2 }]}>
            {versionLine(android)}
          </Text>
        </View>
      </Screen>
      {asking === "leave" ? (
        <Dialog
          title="¿Salir de Humetría?"
          body={`Su llave se queda en este teléfono: para volver a entrar, ${back}.`}
          icon={ICONS.exit}
          buttons={[
            { label: "Cancelar", onPress: () => { setAsking(null); } },
            { label: "Salir", primary: true, onPress: () => void leave() },
          ]}
        />
      ) : null}
      {asking === "remove" ? (
        <Dialog
          title="¿Quitar este teléfono?"
          body={`Se borra su llave de este teléfono y no podrá entrar ni marcar aquí. Para volver, Recursos Humanos le dará otra invitación.${unsent > 0 ? ` ${unsentOnRemoval(unsent)}` : ""}`}
          icon={ICONS.key}
          buttons={[
            { label: "Cancelar", onPress: () => { setAsking(null); } },
            { label: "Quitar", primary: true, danger: true, onPress: () => void remove() },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  action: { minHeight: MIN_TOUCH_TARGET + 8, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  tile: { width: 34, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  actionBody: { flex: 1, gap: 2 },
  actionText: { fontSize: 17, lineHeight: 22 },
  actionSub: { fontSize: 14, lineHeight: 19 },
  brand: { alignItems: "center", gap: 4, marginTop: 4 },
  version: { fontSize: 13, lineHeight: 18 },
  failure: { fontSize: 15, lineHeight: 20 },
});
