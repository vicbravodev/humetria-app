import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "../../hooks/use-session";
import { ApiError } from "../api";
import { forgetDevice } from "../auth";
import { errorMessage } from "../error-messages";
import { fonts, useTheme } from "../tokens";
import { Button } from "./Button";
import { Icon, ICONS } from "./Icon";
import { Enter, Pulse } from "./Motion";

interface LoadStateProps {
  error: unknown;
  onRetry: () => void;
  /** A page opened from another keeps its way back, also when it fails. */
  onBack?: () => void;
  /** What a 404 means on this page, said calmly: there is nothing, not an error. */
  absent?: { title: string; detail: string };
}

/** The shapes of a page while it loads, as the canvas draws them, breathing softly: no words, no spinner. */
function Skeleton() {
  const theme = useTheme();
  const block = { backgroundColor: theme.separator };
  return (
    <Pulse>
      <View accessible accessibilityLabel="Cargando…" style={styles.skeleton}>
        <View style={[styles.line, block, { width: "65%", height: 30 }]} />
        <View style={[styles.line, block, { width: "80%", height: 16 }]} />
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <View style={[styles.line, block, { width: "60%", height: 18 }]} />
          <View style={[styles.line, block, { width: "100%", height: 56, borderRadius: 999 }]} />
        </View>
      </View>
    </Pulse>
  );
}

/** While a page loads, or why it did not: try again, go back, or enter again when the session is over. */
export function LoadState({ error, onRetry, onBack, absent }: LoadStateProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const clearSession = useSession((state) => state.clearSession);
  const unauthorized = error instanceof ApiError && error.status === 401;
  const missing = absent !== undefined && error instanceof ApiError && error.status === 404;

  async function leave() {
    if (error instanceof ApiError && (error.code === "key_unusable" || error.code === "company_gone")) await forgetDevice();
    await clearSession();
  }

  if (error === null) {
    return (
      <View style={[styles.page, { backgroundColor: theme.background, paddingTop: insets.top + 24 }]}>
        <Skeleton />
      </View>
    );
  }

  return (
    <View style={[styles.page, styles.center, { backgroundColor: theme.background }]}>
      {unauthorized ? (
        <Enter index={0} style={styles.words}>
          <View style={[styles.seal, { backgroundColor: theme.secondaryContainer }]}>
            <Icon name={ICONS.lock} color={theme.onSecondaryContainer} size={26} />
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>Su sesión terminó</Text>
          <Text style={[styles.detail, { color: theme.mutedForeground }]}>Por seguridad, vuelva a entrar con su llave. Sus marcas siguen guardadas.</Text>
        </Enter>
      ) : missing ? (
        <View style={styles.words}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>{absent.title}</Text>
          <Text style={[styles.detail, { color: theme.mutedForeground }]}>{absent.detail}</Text>
        </View>
      ) : (
        <Text style={[styles.detail, { color: theme.foreground }]}>{errorMessage(error)}</Text>
      )}
      {missing ? null : (
        <Button title={unauthorized ? "Volver a entrar" : "Reintentar"} onPress={() => {
            if (unauthorized) void leave();
            else onRetry();
          }} />
      )}
      {onBack === undefined || unauthorized ? null : <Button title="Regresar" kind={missing ? "secondary" : "plain"} onPress={onBack} />}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 20 },
  center: { justifyContent: "center", gap: 12 },
  skeleton: { gap: 12 },
  line: { borderRadius: 8 },
  card: { borderRadius: 26, padding: 20, gap: 14, marginTop: 8 },
  words: { gap: 6, marginBottom: 8, alignItems: "center" },
  seal: { width: 64, height: 64, borderRadius: 999, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  title: { fontSize: 22, fontFamily: fonts.semibold, textAlign: "center" },
  detail: { fontSize: 16, lineHeight: 22, fontFamily: fonts.regular, textAlign: "center" },
});
