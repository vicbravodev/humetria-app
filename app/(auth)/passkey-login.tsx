import { StyleSheet, Text, View } from "react-native";

// TODO: stub — passkey (WebAuthn) login via expo-local-authentication + backend.
export default function PasskeyLogin() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Ingreso con Face ID o huella (próximamente)</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center" },
  text: { fontSize: 16 },
});
