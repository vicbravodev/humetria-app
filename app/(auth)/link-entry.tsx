import { StyleSheet, Text, View } from "react-native";

// TODO: stub — one-time link (email OTP) entry, pending backend contract.
export default function LinkEntry() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Ingreso con enlace (próximamente)</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center" },
  text: { fontSize: 16 },
});
