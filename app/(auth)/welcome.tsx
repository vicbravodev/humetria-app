import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { BodyText } from "../../lib/components/BodyText";
import { OutlineButton } from "../../lib/components/OutlineButton";
import { PrimaryButton } from "../../lib/components/PrimaryButton";
import { fonts, spacing, useTheme } from "../../lib/tokens";

export default function Welcome() {
  const router = useRouter();
  const theme = useTheme();

  return (
    <View testID="welcome-screen" style={[styles.container, { backgroundColor: theme.background }]}>
      <Text style={[styles.logo, { color: theme.primary }]}>Humetría</Text>
      <BodyText muted>Elija cómo desea ingresar a su portal.</BodyText>
      <View style={styles.actions}>
        <PrimaryButton
          title="Tengo un código de invitación"
          onPress={() => {
            router.push("/link-entry");
          }}
        />
        <OutlineButton
          title="Usar Face ID o huella digital"
          onPress={() => {
            router.push("/passkey-login");
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: spacing.lg,
    gap: spacing.md,
  },
  logo: { fontSize: 36, fontFamily: fonts.semibold },
  actions: { gap: spacing.sm, marginTop: spacing.md },
});
