import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

export default function Welcome() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Bienvenido a Humetría</Text>
      <Text style={styles.subtitle}>
        Elija cómo desea ingresar a su portal.
      </Text>
      <Pressable
        accessibilityRole="button"
        style={[styles.button, styles.primary]}
        onPress={() => {
          router.push("/link-entry");
        }}
      >
        <Text style={styles.primaryText}>Ingresar con mi enlace</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        style={[styles.button, styles.secondary]}
        onPress={() => {
          router.push("/passkey-login");
        }}
      >
        <Text style={styles.secondaryText}>Usar Face ID o huella digital</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  title: { fontSize: 28, fontWeight: "700" },
  subtitle: { fontSize: 16, color: "#555", marginBottom: 16 },
  button: { paddingVertical: 16, borderRadius: 12, alignItems: "center" },
  primary: { backgroundColor: "#1D4ED8" },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  secondary: { borderWidth: 1, borderColor: "#1D4ED8" },
  secondaryText: { color: "#1D4ED8", fontSize: 16, fontWeight: "600" },
});
