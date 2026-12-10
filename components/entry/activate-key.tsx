import { getEnrolledLevelAsync, SecurityLevel } from "expo-local-authentication";
import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform, StyleSheet, Text, View } from "react-native";

import { useBiometricName } from "../../hooks/use-biometric-name";
import type { OpenedInvitation } from "../../lib/auth";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { lookOf } from "../../lib/home";
import { needsScreenLock } from "../../lib/screen-lock";
import { type, useTheme } from "../../lib/tokens";
import { Badge } from "./badge";
import { EntryFooter } from "./entry-footer";
import { EntryProblem } from "./entry-problem";

interface ActivateKeyProps {
  invitation: OpenedInvitation;
  loading: boolean;
  problem: string | null;
  onActivate: () => void;
}

/** Android without a screen lock: asked first, with the way to the settings; back in the app it goes on where it was. */
function ScreenLockFirst({ onCheck }: { onCheck: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.page, { backgroundColor: theme.page }]}>
      <View style={styles.lockBody}>
        <View style={[styles.lockIcon, { backgroundColor: theme.warnBg }]}>
          <Icon name={ICONS.lock} color={theme.warn} size={32} />
        </View>
        <Text accessibilityRole="header" style={[styles.lockTitle, { color: theme.ink }]}>Primero, un bloqueo de pantalla</Text>
        <Text style={[styles.lockText, { color: theme.ink2 }]}>
          Su llave solo se abre con su huella o su PIN. Este teléfono no tiene ninguno, y sin él no podría marcar ni firmar.
        </Text>
        <Text style={[styles.lockStep, { color: theme.ink2 }]}>{"1. Toque «Abrir ajustes».\n2. Elija PIN, patrón o contraseña.\n3. Regrese a la app: sigue donde se quedó."}</Text>
      </View>
      <EntryFooter>
        <Button title="Abrir ajustes" icon={ICONS.settings} onPress={() => void Linking.sendIntent("android.settings.SECURITY_SETTINGS").catch(() => Linking.openSettings())} />
        <Button title="Ya lo puse" kind="plain" onPress={onCheck} />
      </EntryFooter>
    </View>
  );
}

/** «La marca llega»: the badge takes the company and the name, and the phone makes the key, opened with Face ID, the finger or the PIN. */
export function ActivateKey({ invitation, loading, problem, onActivate }: ActivateKeyProps) {
  const theme = useTheme();
  const biometric = useBiometricName();
  const android = Platform.OS === "android";
  const [lockless, setLockless] = useState(false);
  const opens = android ? "su huella o su PIN" : biometric;
  const button = android ? "huella o PIN" : biometric;

  const check = useCallback(() => {
    if (!android) return;
    void getEnrolledLevelAsync()
      .then((level) => { setLockless(needsScreenLock(Platform.OS, level)); })
      .catch(() => { setLockless(needsScreenLock(Platform.OS, SecurityLevel.NONE)); });
  }, [android]);

  // Checked on arrival and again when the person comes back from the settings.
  useEffect(() => {
    check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => { subscription.remove(); };
  }, [check]);

  if (lockless) return <ScreenLockFirst onCheck={check} />;

  return (
    <View style={[styles.page, { backgroundColor: theme.page }]}>
      <View style={styles.center}>
        <Badge company={lookOf(invitation.company)} firstName={invitation.person.firstName} center={invitation.center} />
        <View style={styles.words}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>{`Le damos la bienvenida, ${invitation.person.firstName}`}</Text>
          <Text style={[styles.body, { color: theme.ink2 }]}>
            {`Ahora su teléfono crea su llave: queda en el chip seguro y nunca sale de ahí. Con ella marca y firma; la desbloquea ${opens}.`}
          </Text>
          <Text style={[styles.small, { color: theme.ink2 }]}>Humetría no ve ni guarda su rostro ni su huella. Solo puede haber un teléfono activo por persona.</Text>
        </View>
        <EntryProblem problem={problem} />
      </View>
      <EntryFooter>
        <Button title={loading ? "Un momento…" : `Activar mi llave con ${button}`} icon={ICONS.key} disabled={loading} onPress={onActivate} />
      </EntryFooter>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 26 },
  words: { gap: 8 },
  title: { ...type.title, fontSize: 26, lineHeight: 32, textAlign: "center" },
  body: { fontSize: 16, lineHeight: 22, textAlign: "center" },
  small: { fontSize: 14, lineHeight: 19, textAlign: "center", marginTop: 2 },
  lockBody: { flex: 1, justifyContent: "center", gap: 16, paddingHorizontal: 24 },
  lockIcon: { width: 64, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  lockTitle: { fontSize: 28, lineHeight: 36 },
  lockText: { fontSize: 16, lineHeight: 24 },
  lockStep: { fontSize: 15, lineHeight: 22 },
});
