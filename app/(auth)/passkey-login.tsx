import { authenticateAsync } from "expo-local-authentication";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import { useBiometricName } from "../../hooks/use-biometric-name";
import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { forgetDevice, readDevice, signIn, type StoredDevice } from "../../lib/auth";
import { EntryPage } from "../../components/entry/entry-page";
import { EntryProblem } from "../../components/entry/entry-problem";
import { Button } from "../../lib/components/Button";
import { errorMessage } from "../../lib/error-messages";
import { unlockLabel } from "../../lib/evidence-words";

const CANCELLED = ["user_cancel", "system_cancel", "app_cancel"];

// expo-local-authentication has no web implementation. A cancel is the person's choice: it says nothing.
async function confirmIdentity(): Promise<"yes" | "no" | "cancelled"> {
  if (Platform.OS === "web") return "yes";
  const result = await authenticateAsync({ promptMessage: "Confirme que es usted" });
  if (result.success) return "yes";
  return CANCELLED.includes(result.error) ? "cancelled" : "no";
}

export default function PasskeyLogin() {
  const router = useRouter();
  const unlock = unlockLabel(Platform.OS, useBiometricName());
  const setSession = useSession((state) => state.setSession);
  // Read once: the session ended with the app open, so the key is asked for right away and only this once.
  const [ended] = useState(() => useSession.getState().expired);
  const asked = useRef(false);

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

  const enter = useCallback(async ({ slug, deviceKeyId, hardware }: StoredDevice) => {
    setLoading(true);
    setError(null);
    try {
      // A key in the hardware asks for the face or the finger itself, when it signs.
      if (hardware !== true) {
        const confirmed = await confirmIdentity();
        if (confirmed !== "yes") {
          if (confirmed === "no") setError("No pudimos confirmar su identidad.");
          return;
        }
      }
      const { person, session } = hardware === true ? await signIn(slug, deviceKeyId, "Confirme que es usted") : await signIn(slug, deviceKeyId);
      await setSession({ slug, name: person.fullName, token: session.token });
      router.replace("/(worker)");
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "key_unusable") {
        await forgetDevice();
        setKeyUnusable(true);
      }
      // Cancelling the face or the finger the key asked for is not an error: the button waits.
      if (caught instanceof ApiError && caught.code === "cancelled") return;
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [router, setSession]);

  useEffect(() => {
    if (!ended || asked.current || device == null) return;
    asked.current = true;
    useSession.getState().forgetExpired();
    void enter(device);
  }, [ended, device, enter]);

  const footer = keyUnusable ? (
    <Button title="Abrir mi invitación" kind="secondary" onPress={() => { router.replace("/link-entry"); }} />
  ) : device ? (
    <Button title={loading ? "Un momento…" : unlock} disabled={loading} onPress={() => void enter(device)} />
  ) : null;

  return (
    <EntryPage
      title="Entre con su llave"
      subtitle={ended ? "Su sesión terminó tras un rato sin uso. Confirme que es usted para seguir." : "El teléfono le pedirá su rostro, su huella o su código."}
      footer={footer}
    >
      {device === null ? <EntryProblem problem="Este teléfono aún no está registrado. Abra su enlace de invitación." /> : null}
      <EntryProblem problem={error} />
    </EntryPage>
  );
}
