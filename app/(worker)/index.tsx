import { ScrollView, StyleSheet, Text } from "react-native";

import { useToday } from "../../hooks/use-today";
import { ATTENDANCE_LABELS } from "../../lib/attendance";
import { BodyText } from "../../lib/components/BodyText";
import { Card } from "../../lib/components/Card";
import { Label } from "../../lib/components/Label";
import { fonts, spacing, useTheme } from "../../lib/tokens";

export default function Home() {
  const { companyName, attendance, pending } = useToday();
  const theme = useTheme();

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}
    >
      <Text style={[styles.greeting, { color: theme.foreground }]}>
        Bienvenido a {companyName}
      </Text>

      <Card testID="attendance-card">
        <Label>Asistencia de hoy</Label>
        <Text style={[styles.cardValue, { color: theme.foreground }]}>
          {ATTENDANCE_LABELS[attendance]}
        </Text>
      </Card>

      <Text style={[styles.sectionTitle, { color: theme.foreground }]}>Pendientes</Text>
      {pending.map((item) => (
        <Card key={item.id} testID="pending-item">
          <BodyText>{item.title}</BodyText>
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md },
  greeting: { fontSize: 24, fontFamily: fonts.bold },
  cardValue: { fontSize: 20, fontFamily: fonts.semibold },
  sectionTitle: { fontSize: 18, fontFamily: fonts.semibold, marginTop: spacing.sm },
});
