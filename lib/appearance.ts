import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance } from "react-native";

/** «Apariencia» in Cuenta: as the phone (default), always light or always dark. Kept in the phone, never sent. */
export type Look = "auto" | "light" | "dark";

export const LOOK_NAMES: Record<Look, string> = { auto: "Automática", light: "Clara", dark: "Oscura" };

const KEY = "appearance";

function isLook(value: string | null): value is Look {
  return value === "auto" || value === "light" || value === "dark";
}

export async function savedLook(): Promise<Look> {
  const saved = await AsyncStorage.getItem(KEY);
  return isLook(saved) ? saved : "auto";
}

/** When the app opens: the person's choice before the first screen. */
export async function restoreLook(): Promise<Look> {
  const look = await savedLook();
  Appearance.setColorScheme(look);
  return look;
}

export async function chooseLook(look: Look): Promise<void> {
  Appearance.setColorScheme(look);
  await AsyncStorage.setItem(KEY, look);
}
