import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Image, StyleSheet, Text, TextInput, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { previewInvitation, registerDevice } from "../../lib/auth";
import { BodyText } from "../../lib/components/BodyText";
import { Label } from "../../lib/components/Label";
import { PrimaryButton } from "../../lib/components/PrimaryButton";
import { errorMessage } from "../../lib/error-messages";
import { extractInvitationToken } from "../../lib/invitation-token";
import { fonts, MIN_TOUCH_TARGET, radius, spacing, useTheme } from "../../lib/tokens";
import type { InvitationPreview } from "../../types/worker";

interface PreviewedInvitation extends InvitationPreview {
  token: string;
}

export default function LinkEntry() {
  const router = useRouter();
  const theme = useTheme();
  const params = useLocalSearchParams<{ token?: string }>();
  const setSession = useSession((state) => state.setSession);

  const [input, setInput] = useState(params.token ?? "");
  const [invitation, setInvitation] = useState<PreviewedInvitation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setLoading(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(errorMessage(caught));
      // A 422 means the challenge is no longer good: preview again.
      if (caught instanceof ApiError && caught.status === 422) setInvitation(null);
    } finally {
      setLoading(false);
    }
  }

  async function preview() {
    const token = extractInvitationToken(input);
    setInvitation({ ...(await previewInvitation(token)), token });
  }

  async function register({ token, challenge }: PreviewedInvitation) {
    const { company, person, session } = await registerDevice(token, challenge);
    await setSession({ slug: company.slug, name: person.fullName, token: session.token });
    router.replace("/(worker)");
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {invitation === null ? (
        <>
          <Label>Pegue el enlace de su invitación</Label>
          <TextInput
            accessibilityLabel="Enlace de invitación"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading}
            onChangeText={setInput}
            value={input}
            style={[
              styles.input,
              { backgroundColor: theme.card, borderColor: theme.border, color: theme.foreground },
            ]}
          />
          <PrimaryButton
            title={loading ? "Un momento…" : "Continuar"}
            disabled={loading || input.trim() === ""}
            onPress={() => void run(preview)}
          />
        </>
      ) : (
        <>
          {invitation.company.logoUrl ? (
            <Image
              accessibilityLabel={`Logotipo de ${invitation.company.name}`}
              resizeMode="contain"
              source={{ uri: invitation.company.logoUrl }}
              style={styles.logo}
            />
          ) : null}
          <Text style={[styles.company, { color: theme.foreground }]}>
            {invitation.company.name}
          </Text>
          <PrimaryButton
            title={loading ? "Un momento…" : "Registrar este teléfono"}
            disabled={loading}
            onPress={() => void run(() => register(invitation))}
          />
        </>
      )}
      {error !== null ? <BodyText>{error}</BodyText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: spacing.lg, gap: spacing.md },
  input: {
    minHeight: MIN_TOUCH_TARGET,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    fontFamily: fonts.regular,
  },
  logo: { width: 96, height: 96, alignSelf: "center" },
  company: { fontSize: 24, fontFamily: fonts.bold, textAlign: "center" },
});
