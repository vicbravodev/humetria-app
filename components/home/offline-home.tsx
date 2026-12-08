import { router } from "expo-router";
import { StyleSheet, Text } from "react-native";

import { useOffline } from "../../hooks/use-offline";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { Screen } from "../../lib/components/Screen";
import { FEW_TICKETS } from "../../lib/offline/words";
import { fonts, useTheme } from "../../lib/tokens";
import type { NextMark } from "../../types/worker";
import { OfflineQueue } from "./offline-queue";

const CHOICES: readonly { type: NextMark; label: string }[] = [
  { type: "start", label: "Marcar entrada" },
  { type: "break_start", label: "Salir a comer" },
  { type: "break_end", label: "Regresar de comer" },
  { type: "end", label: "Marcar salida" },
];

/** Inicio without a connection: the phone cannot tell the next step, so the person says which mark it is. */
export function OfflineHome() {
  const theme = useTheme();
  const { context, tickets } = useOffline();
  const few = context !== null && context.offline && tickets > 0 && tickets <= 2;

  return (
    <Screen title="Sin conexión" subtitle="Puede marcar: la marca se guarda en el teléfono y se envía sola al volver la conexión.">
      {few ? <Text style={[styles.box, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{FEW_TICKETS}</Text> : null}
      <ListGroup title="¿Qué quiere marcar?">
        {CHOICES.map((choice, index) => (
          <ListRow
            key={choice.type}
            first={index === 0}
            title={choice.label}
            trailing={<Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />}
            onPress={() => {
              router.push({ pathname: "/mark-offline", params: { type: choice.type } });
            }}
          />
        ))}
      </ListGroup>
      <OfflineQueue />
    </Screen>
  );
}

const styles = StyleSheet.create({ box: { fontSize: 15, fontFamily: fonts.medium, padding: 12, borderRadius: 16, overflow: "hidden" } });
