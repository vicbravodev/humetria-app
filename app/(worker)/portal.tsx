import { StyleSheet, Text, View } from "react-native";

// TODO: stub — vacation portal, document signing with passkey.
export default function Portal() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Portal (próximamente)</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center" },
  text: { fontSize: 16 },
});
