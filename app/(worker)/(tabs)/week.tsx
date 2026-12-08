import { StyleSheet, Text, View } from "react-native";

// TODO: stub — weekly attendance summary.
export default function Week() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Mi semana (próximamente)</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center" },
  text: { fontSize: 16 },
});
