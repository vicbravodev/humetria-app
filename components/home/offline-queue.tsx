import { Alert, Pressable, StyleSheet, Text } from "react-native";

import { discardMark, useOffline } from "../../hooks/use-offline";
import { ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { Tile } from "../../lib/components/Tile";
import type { QueuedMark } from "../../lib/offline/queue";
import { markLine, queueCount, refusedText, unsavedOnServer } from "../../lib/offline/words";
import { fonts, useTheme } from "../../lib/tokens";

const DISPLAY_ZONE = "America/Mexico_City";

function understood(slug: string, mark: QueuedMark) {
  if (!unsavedOnServer(mark.reason)) {
    void discardMark(slug, mark.seq);
    return;
  }
  Alert.alert("¿Quitar esta marca?", "Recursos Humanos no la tiene. Si la quita del teléfono, se pierde. Pida una corrección en Mi semana.", [
    { text: "Conservar", style: "cancel" },
    { text: "Quitar", style: "destructive", onPress: () => void discardMark(slug, mark.seq) },
  ]);
}

/** «Por enviar»: the marks kept in the phone, and those the server did not accept until the person says they understood. */
export function OfflineQueue() {
  const theme = useTheme();
  const { slug, marks } = useOffline();
  if (slug === null || marks.length === 0) return null;
  const waiting = marks.filter((mark) => mark.state === "queued").length;

  return (
    <ListGroup title={waiting > 0 ? queueCount(waiting) : "Marcas no aceptadas"}>
      {marks.map((mark, index) => (
        <ListRow
          key={mark.seq}
          first={index === 0}
          title={markLine(mark.item.type, mark.createdAt, DISPLAY_ZONE)}
          subtitle={mark.state === "queued" ? "Guardada en el teléfono. Se enviará sola." : refusedText(mark.reason)}
          leading={<Tile icon={ICONS.clock} />}
          trailing={
            mark.state === "kept" ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => {
                understood(slug, mark);
              }}>
                <Text style={[styles.action, { color: theme.primary }]}>Entendido</Text>
              </Pressable>
            ) : null
          }
        />
      ))}
    </ListGroup>
  );
}

const styles = StyleSheet.create({ action: { fontSize: 15, fontFamily: fonts.semibold } });
