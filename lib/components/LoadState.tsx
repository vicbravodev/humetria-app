import { StyleSheet, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { ApiError } from "../api";
import { forgetDevice } from "../auth";
import { errorMessage } from "../error-messages";
import { spacing, useTheme } from "../tokens";
import { BodyText } from "./BodyText";
import { PrimaryButton } from "./PrimaryButton";

interface LoadStateProps {
  error: unknown;
  onRetry: () => void;
}

/** While a page loads, or why it did not: try again, or enter again when the session is over. */
export function LoadState({ error, onRetry }: LoadStateProps) {
  const theme = useTheme();
  const clearSession = useSession((state) => state.clearSession);
  const unauthorized = error instanceof ApiError && error.status === 401;

  async function leave() {
    if (error instanceof ApiError && error.code === "key_unusable") await forgetDevice();
    await clearSession();
  }

  return (
    <View style={[styles.status, { backgroundColor: theme.background }]}>
      {error === null ? (
        <BodyText muted>Cargando…</BodyText>
      ) : (
        <>
          <BodyText>{errorMessage(error)}</BodyText>
          <PrimaryButton title={unauthorized ? "Volver a entrar" : "Reintentar"} onPress={() => {
              if (unauthorized) void leave();
              else onRetry();
            }} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ status: { flex: 1, justifyContent: "center", padding: spacing.lg, gap: spacing.md } });
