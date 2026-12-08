import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { Toggle } from "../../lib/components/Toggle";
import { errorMessage } from "../../lib/error-messages";
import { fetchNotices, saveNotices, topicLine, type Notices, type NoticeTopic } from "../../lib/notices";
import { fonts, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

function back() {
  router.back();
}

function line(topic: NoticeTopic): { subtitle?: string } {
  const text = topicLine(topic);
  return text === null ? {} : { subtitle: text };
}

function Topics({ session, notices }: { session: WorkerSession; notices: Notices }) {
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
      {failure === null ? null : <Text accessibilityRole="alert" style={[styles.notice, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{failure}</Text>}
      {mutable.length === 0 ? null : (
        <ListGroup title="Puede apagarlos">
          {mutable.map((topic, index) => (
            <ListRow
              key={topic.topic}
              first={index === 0}
              title={topic.label}
              {...line(topic)}
              trailing={<Toggle label={topic.label} value={!topic.muted} onChange={(on) => void turn(topic, on)} />}
            />
          ))}
        </ListGroup>
      )}
      {locked.length === 0 ? null : (
        <ListGroup title="Le llegan siempre">
          {locked.map((topic, index) => (
            <ListRow key={topic.topic} first={index === 0} title={topic.label} {...line(topic)} trailing={<Icon name={ICONS.lock} color={theme.mutedForeground} size={16} />} />
          ))}
        </ListGroup>
      )}
      <Text style={[styles.footer, { color: theme.mutedForeground }]}>El correo siempre llega. Su empresa manda siempre los de abajo.</Text>
    </>
  );
}

/** «Mis avisos»: as in the portal, which notices also arrive by WhatsApp; each change is saved at the switch. */
export default function NoticesScreen() {
  const theme = useTheme();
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
      <Screen title="Mis avisos" subtitle="Sus avisos le llegan por correo." onBack={back}>
        <Text style={[styles.notice, { color: theme.warningForeground, backgroundColor: theme.warning }]}>
          No tiene un celular registrado: sus avisos le llegan por correo. Pida a Recursos Humanos que lo registre.
        </Text>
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
  notice: { fontSize: 15, lineHeight: 21, fontFamily: fonts.medium, padding: 14, borderRadius: 16, overflow: "hidden" },
  footer: { fontSize: 13, lineHeight: 18, fontFamily: fonts.regular, marginHorizontal: 16 },
});
