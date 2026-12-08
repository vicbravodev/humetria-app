import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// Readable with the screen locked once the phone was unlocked after starting: the app also opens locked (a notification,
// the Live Activity, a background delivery), and the default (only while unlocked) made it look signed out.
const AFTER_UNLOCK = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

// expo-secure-store has no web implementation, so web falls back to AsyncStorage.
export function getItem(key: string): Promise<string | null> {
  return Platform.OS === "web" ? AsyncStorage.getItem(key) : SecureStore.getItemAsync(key);
}

export function setItem(key: string, value: string): Promise<void> {
  return Platform.OS === "web"
    ? AsyncStorage.setItem(key, value)
    : SecureStore.setItemAsync(key, value, AFTER_UNLOCK);
}

export function removeItem(key: string): Promise<void> {
  return Platform.OS === "web" ? AsyncStorage.removeItem(key) : SecureStore.deleteItemAsync(key);
}
