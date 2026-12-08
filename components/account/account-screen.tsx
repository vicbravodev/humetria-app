import { useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useHome } from "../../hooks/use-home";
import { ArrivalSwitch } from "./arrival-switch";
import { useSession } from "../../hooks/use-session";
import { removePhone, signOut } from "../../lib/account";
import { APP_VERSION } from "../../lib/api";
import { forgetDevice } from "../../lib/auth";
import { BodyText } from "../../lib/components/BodyText";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { errorMessage } from "../../lib/error-messages";
import { fonts, MIN_TOUCH_TARGET, useTheme } from "../../lib/tokens";

function initials(fullName: string): string {
  return fullName
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

function Action({ title, danger = false, onPress }: { title: string; danger?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.action}>
      <Text style={[styles.actionText, { color: danger ? theme.danger : theme.primary }]}>{title}</Text>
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
    <Screen title="Su cuenta">
      <ListGroup>
        <ListRow
          first
          title={data.person.fullName}
          subtitle={data.company.name}
          leading={
            <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
              <Text style={[styles.initials, { color: theme.primary }]}>{initials(data.person.fullName)}</Text>
            </View>
          }
        />
      </ListGroup>
      <ListGroup title="Avisos">
        <ArrivalSwitch session={current} />
      </ListGroup>
      <ListGroup title="Este teléfono">
        <Action title="Salir" onPress={() => void leave()} />
        <View style={[styles.separator, { backgroundColor: theme.separator }]} />
        <Action title="Quitar este teléfono" danger onPress={confirmRemove} />
      </ListGroup>
      {failure !== null ? <Text style={[styles.failure, { color: theme.danger }]}>{errorMessage(failure)}</Text> : null}
      <BodyText muted>
        Salir cierra su sesión; su llave sigue en este teléfono. Humetría {APP_VERSION}
        {Platform.OS === "ios" ? " para iPhone" : " para Android"}.
      </BodyText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  initials: { fontSize: 17, fontFamily: fonts.semibold },
  action: { minHeight: MIN_TOUCH_TARGET + 8, justifyContent: "center", paddingHorizontal: 16 },
  actionText: { fontSize: 17, fontFamily: fonts.regular },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  failure: { fontSize: 15, fontFamily: fonts.regular },
});
