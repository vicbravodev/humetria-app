import { ScrollView, StyleSheet, Text, View } from "react-native";

import { useToday } from "../../hooks/use-today";
import { ATTENDANCE_LABELS } from "../../lib/attendance";

export default function Home() {
  const { companyName, attendance, pending } = useToday();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.greeting}>Bienvenido a {companyName}</Text>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Asistencia de hoy</Text>
        <Text style={styles.cardValue}>{ATTENDANCE_LABELS[attendance]}</Text>
      </View>

      <Text style={styles.sectionTitle}>Pendientes</Text>
      {pending.map((item) => (
        <View key={item.id} testID="pending-item" style={styles.pending}>
          <Text style={styles.pendingText}>{item.title}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 16 },
  greeting: { fontSize: 24, fontWeight: "700" },
  card: { padding: 16, borderRadius: 12, backgroundColor: "#EFF6FF", gap: 4 },
  cardLabel: { fontSize: 14, color: "#555" },
  cardValue: { fontSize: 20, fontWeight: "600" },
  sectionTitle: { fontSize: 18, fontWeight: "600", marginTop: 8 },
  pending: { padding: 14, borderRadius: 10, borderWidth: 1, borderColor: "#ddd" },
  pendingText: { fontSize: 16 },
});
