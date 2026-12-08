import { authenticateAsync } from "expo-local-authentication";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { forgetDevice, readDevice, signIn, type StoredDevice } from "../../lib/auth";
import { BodyText } from "../../lib/components/BodyText";
import { OutlineButton } from "../../lib/components/OutlineButton";
import { PrimaryButton } from "../../lib/components/PrimaryButton";
import { errorMessage } from "../../lib/error-messages";
import { spacing, useTheme } from "../../lib/tokens";

// expo-local-authentication has no web implementation.
async function confirmIdentity(): Promise<boolean> {
  if (Platform.OS === "web") return true;
  const result = await authenticateAsync({ promptMessage: "Confirme que es usted" });
  return result.success;
}

export default function PasskeyLogin() {
  const router = useRouter();
  const theme = useTheme();
  const setSession = useSession((state) => state.setSession);

  // undefined while SecureStore is being read.
  const [device, setDevice] = useState<StoredDevice | null | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyUnusable, setKeyUnusable] = useState(false);

  useEffect(() => {
    void readDevice().then((stored) => {
      setDevice(stored);
      if (stored === null) router.replace("/link-entry");
    });
  }, [router]);

  async function enter({ slug, deviceKeyId, hardware }: StoredDevice) {
    setLoading(true);
    setError(null);
    try {
      // A key in the hardware asks for the face or the finger itself, when it signs.
      if (hardware !== true && !(await confirmIdentity())) {
        setError("No pudimos confirmar su identidad.");
        return;
      }
      const { person, session } = hardware === true ? await signIn(slug, deviceKeyId, "Confirme que es usted") : await signIn(slug, deviceKeyId);
      await setSession({ slug, name: person.fullName, token: session.token });
      router.replace("/(worker)");
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "key_unusable") {
        await forgetDevice();
        setKeyUnusable(true);
      }
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {device === null ? (
        <BodyText>Este teléfono aún no está registrado. Abra su enlace de invitación.</BodyText>
      ) : null}
      {device && !keyUnusable ? (
        <PrimaryButton
          title={loading ? "Un momento…" : "Usar Face ID o huella digital"}
          disabled={loading}
          onPress={() => void enter(device)}
        />
      ) : null}
      {error !== null ? <BodyText>{error}</BodyText> : null}
      {keyUnusable ? (
        <OutlineButton
          title="Abrir mi invitación"
          onPress={() => {
            router.replace("/link-entry");
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: spacing.lg, gap: spacing.md },
});
