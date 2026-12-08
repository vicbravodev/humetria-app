import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert } from "react-native";

/*
 * «Mi jornada en la pantalla bloqueada»: the Live Activity and the Dynamic Island (iOS), the ongoing notification (Android).
 * The person's choice (Victor, 2026-12-08): off until they answer the question after their first entry, or turn it on in Cuenta.
 */

const KEY = "humetria-live-day";

export type LiveDayChoice = "on" | "off";

/** What the person chose, or null while they have not been asked. */
export async function liveDayChoice(): Promise<LiveDayChoice | null> {
  const value = await AsyncStorage.getItem(KEY);
  return value === "on" || value === "off" ? value : null;
}

export async function setLiveDay(on: boolean): Promise<void> {
  await AsyncStorage.setItem(KEY, on ? "on" : "off");
}

/** The question after the first entry: asked once, whatever the answer; `changed` lets the screen put the day on at once. */
export async function askLiveDay(changed: () => void): Promise<void> {
  if ((await liveDayChoice()) !== null) return;
  function answer(on: boolean) {
    void setLiveDay(on).then(changed);
  }
  Alert.alert(
    "¿Ver su jornada en la pantalla bloqueada?",
    "Mientras trabaja, su tiempo y su siguiente paso se ven ahí sin abrir la app. Puede cambiarlo en Cuenta.",
    [
      { text: "Ahora no", style: "cancel", onPress: () => { answer(false); } },
      { text: "Mostrarla", onPress: () => { answer(true); } },
    ],
  );
}
