import { ScrollView, StyleSheet, Text, View } from "react-native";

import { useHome } from "../../../hooks/use-home";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { ATTENDANCE_LABELS, MARK_LABELS } from "../../../lib/attendance";
import { forgetDevice } from "../../../lib/auth";
import { BodyText } from "../../../lib/components/BodyText";
import { Card } from "../../../lib/components/Card";
import { Label } from "../../../lib/components/Label";
import { PrimaryButton } from "../../../lib/components/PrimaryButton";
import { errorMessage } from "../../../lib/error-messages";
import { attendanceState } from "../../../lib/home";
import { fonts, spacing, useTheme } from "../../../lib/tokens";
import type { HomeData, NextMark } from "../../../types/worker";

const KNOWN_SECTIONS = ["vacations", "attendance", "survey"];

const NEXT_LABELS: Record<NextMark, string> = {
  start: MARK_LABELS.entry,
  break_start: MARK_LABELS.break_start,
  break_end: MARK_LABELS.break_end,
  end: MARK_LABELS.exit,
};

function AttendanceCard({ day }: { day: NonNullable<HomeData["day"]> }) {
  const theme = useTheme();
  const state = attendanceState(day);

  return (
    <Card testID="attendance-card">
      <Label>Asistencia de hoy</Label>
      <Text style={[styles.cardValue, { color: theme.foreground }]}>
        {state === null ? "Sin marcas por hacer hoy" : ATTENDANCE_LABELS[state]}
      </Text>
      {day.next.length > 0 ? (
        <BodyText muted>Sigue: {day.next.map((mark) => NEXT_LABELS[mark]).join(" o ")}</BodyText>
      ) : null}
    </Card>
  );
}

export default function Home() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const clearSession = useSession((state) => state.clearSession);
  const { data, error, refetch } = useHome(session);

  const unauthorized = error instanceof ApiError && error.status === 401;

  async function leave() {
    if (error instanceof ApiError && error.code === "key_unusable") await forgetDevice();
    await clearSession();
  }

  if (unauthorized || data === undefined) {
    return (
      <View style={[styles.status, { backgroundColor: theme.background }]}>
        {error === null ? (
          <BodyText muted>Cargando…</BodyText>
        ) : (
          <>
            <BodyText>{errorMessage(error)}</BodyText>
            <PrimaryButton
              title={unauthorized ? "Volver a entrar" : "Reintentar"}
              onPress={() => void (unauthorized ? leave() : refetch())}
            />
          </>
        )}
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}
    >
      <Text style={[styles.greeting, { color: theme.foreground }]}>
        Hola, {data.person.firstName}
      </Text>
      <BodyText muted>{data.company.name}</BodyText>

      {data.day !== null ? <AttendanceCard day={data.day} /> : null}

      {data.sections
        .filter((section) => KNOWN_SECTIONS.includes(section.key))
        .map((section) => (
          <Card key={section.key}>
            <Label>{section.label}</Label>
            <BodyText muted>{section.description}</BodyText>
            {typeof section.pending === "number" && section.pending > 0 ? (
              <BodyText>Pendientes: {section.pending}</BodyText>
            ) : null}
          </Card>
        ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md },
  status: { flex: 1, justifyContent: "center", padding: spacing.lg, gap: spacing.md },
  greeting: { fontSize: 24, fontFamily: fonts.semibold },
  cardValue: { fontSize: 20, fontFamily: fonts.semibold },
});
