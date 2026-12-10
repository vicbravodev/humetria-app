import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { Toggle } from "../../lib/components/Toggle";
import { errorMessage } from "../../lib/error-messages";
import { fetchNotices, saveNotices, topicLine, type Notices, type NoticeTopic } from "../../lib/notices";
import { useTheme } from "../../lib/tokens";
import { Note } from "../../lib/components/Note";
import type { WorkerSession } from "../../types/worker";

function back() {
  router.back();
}

function line(topic: NoticeTopic): { subtitle?: string } {
  const text = topicLine(topic);
  return text === null ? {} : { subtitle: text };
}

function Topics({ session, notices, closed = false }: { session: WorkerSession; notices: Notices; closed?: boolean }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const setSession = useSession((state) => state.setSession);
  const [failure, setFailure] = useState<string | null>(null);
  const key = ["notices", session.slug];
  const mutable = notices.topics.filter((topic) => topic.canMute);
  const locked = notices.topics.filter((topic) => !topic.canMute);

  async function turn(topic: NoticeTopic, on: boolean) {
    setFailure(null);
    const before = notices;
    const topics = notices.topics.map((each) => (each.topic === topic.topic ? { ...each, muted: !on } : each));
    queryClient.setQueryData<Notices>(key, { ...notices, topics });
    try {
      const muted = topics.filter((each) => each.canMute && each.muted).map((each) => each.topic);
      queryClient.setQueryData<Notices>(key, await saveNotices(session, muted, setSession));
    } catch (error) {
      queryClient.setQueryData<Notices>(key, before);
      setFailure(errorMessage(error));
    }
  }

  return (
    <>
      {failure === null ? null : <Note kind="warn">{failure}</Note>}
      {mutable.length === 0 ? null : (
        <View style={closed ? styles.closed : null}>
        <ListGroup title="Por WhatsApp">
          {mutable.map((topic, index) => (
            <ListRow
              key={topic.topic}
              first={index === 0}
              title={topic.label}
              {...line(topic)}
              trailing={<Toggle label={topic.label} value={!topic.muted && !closed} disabled={closed} onChange={(on) => void turn(topic, on)} />}
            />
          ))}
        </ListGroup>
        </View>
      )}
      {locked.length === 0 ? null : (
        <ListGroup title="Le llegan siempre">
          {locked.map((topic, index) => (
            <ListRow key={topic.topic} first={index === 0} title={topic.label} {...line(topic)} trailing={<Icon name={ICONS.lock} color={theme.ink3} size={16} />} />
          ))}
        </ListGroup>
      )}
      {notices.topics.length === 0 ? null : (
        <Text style={[styles.footer, { color: theme.ink2 }]}>
          {locked.length === 0 ? "El correo siempre avisa." : "El correo siempre avisa. Los de «Le llegan siempre» su empresa los manda también por WhatsApp."}
        </Text>
      )}
    </>
  );
}

/** «Mis avisos»: as in the portal, which notices also arrive by WhatsApp; each change is saved at the switch. */
export default function NoticesScreen() {
  const session = useSession((state) => state.session);
  const read = useQuery({
    queryKey: ["notices", session?.slug],
    queryFn: () => {
      if (session === null) throw new ApiError("session_expired", 401);
      return fetchNotices(session);
    },
    enabled: session !== null,
    retry: false,
  });

  if (session === null || read.data === undefined) return <LoadState error={read.error} onRetry={() => void read.refetch()} />;
  const notices = read.data;

  if (notices.mobileEnding === null) {
    return (
      <Screen title="Mis avisos" onBack={back}>
        <Note kind="info">Para elegir avisos por WhatsApp, Recursos Humanos necesita registrar su celular. Mientras, todos le llegan por correo.</Note>
        <Topics session={session} notices={notices} closed />
      </Screen>
    );
  }

  return (
    <Screen title="Mis avisos" subtitle={`Elija qué avisos le llegan también por WhatsApp, al celular que termina en ${notices.mobileEnding}.`} onBack={back}>
      <Topics session={session} notices={notices} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  closed: { opacity: 0.45 },
  footer: { fontSize: 13, lineHeight: 18, marginHorizontal: 16 },
});
