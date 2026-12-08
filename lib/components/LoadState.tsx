import { StyleSheet, View } from "react-native";

import { errorMessage } from "../error-messages";
import { spacing, useTheme } from "../tokens";
import { BodyText } from "./BodyText";
import { PrimaryButton } from "./PrimaryButton";

interface LoadStateProps {
  error: unknown;
  onRetry: () => void;
}

/** While a page loads, or why it did not, with a way to try again. */
export function LoadState({ error, onRetry }: LoadStateProps) {
  const theme = useTheme();

  return (
    <View style={[styles.status, { backgroundColor: theme.background }]}>
      {error === null ? (
        <BodyText muted>Cargando…</BodyText>
      ) : (
        <>
          <BodyText>{errorMessage(error)}</BodyText>
          <PrimaryButton title="Reintentar" onPress={onRetry} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ status: { flex: 1, justifyContent: "center", padding: spacing.lg, gap: spacing.md } });
