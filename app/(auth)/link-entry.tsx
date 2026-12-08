import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Image, StyleSheet, Text, TextInput, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { type OpenedInvitation, previewInvitation, registerDevice } from "../../lib/auth";
import { BodyText } from "../../lib/components/BodyText";
import { Label } from "../../lib/components/Label";
import { PrimaryButton } from "../../lib/components/PrimaryButton";
import { errorMessage } from "../../lib/error-messages";
import { readInvitation } from "../../lib/invitation-token";
import { fonts, MIN_TOUCH_TARGET, radius, spacing, useTheme } from "../../lib/tokens";

export default function LinkEntry() {
  const router = useRouter();
  const theme = useTheme();
  const params = useLocalSearchParams<{ token?: string }>();
  const setSession = useSession((state) => state.setSession);

  const [input, setInput] = useState(params.token ?? "");
  const [invitation, setInvitation] = useState<OpenedInvitation | null>(null);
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
    setInvitation(await previewInvitation(readInvitation(input)));
  }

  // A link that opened the app brings its token: the invitation opens at once.
  const linked = params.token;
  useEffect(() => {
    if (linked === undefined || linked === "") return;
    let current = true;
    setLoading(true);
    previewInvitation({ token: linked })
      .then(
        (opened) => {
          if (current) setInvitation(opened);
        },
        (caught: unknown) => {
          if (current) setError(errorMessage(caught));
        },
      )
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [linked]);

  async function register({ token, challenge }: OpenedInvitation) {
    const { company, person, session } = await registerDevice(token, challenge);
    await setSession({ slug: company.slug, name: person.fullName, token: session.token });
    router.replace("/(worker)");
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {invitation === null ? (
        <>
          <Label>Escriba el código de su invitación</Label>
          <BodyText muted>
            Viene en el correo de su empresa, o se lo da Recursos Humanos. También puede pegar el
            enlace.
          </BodyText>
          <TextInput
            accessibilityLabel="Código o enlace de invitación"
            placeholder="K7Q4-MP2X"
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
          {invitation.company.logo ? (
            <Image
              accessibilityLabel={`Logotipo de ${invitation.company.name}`}
              resizeMode="contain"
              source={{ uri: invitation.company.logo.url }}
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
  company: { fontSize: 24, fontFamily: fonts.semibold, textAlign: "center" },
});
