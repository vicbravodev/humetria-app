import AsyncStorage from "@react-native-async-storage/async-storage";

import { SESSION_STORAGE_KEY } from "../hooks/use-session";
import { forgetDevice, PENDING_KEY } from "./auth";
import { removeItem } from "./storage";

const INSTALLED = "installed";

/**
 * iOS keeps the keychain after the app is deleted, and AsyncStorage goes with the app. On the first open of a new install,
 * what the keychain kept from an earlier one (its session, its company, its phone key) is forgotten, so a reinstall never
 * opens inside a session of another server or company. An app already in use (an update) has things in AsyncStorage and
 * keeps its session.
 */
export async function forgetPreviousInstall(): Promise<void> {
  if ((await AsyncStorage.getItem(INSTALLED)) !== null) return;
  const inUse = (await AsyncStorage.getAllKeys()).length > 0;
  if (!inUse) {
    await forgetDevice();
    await removeItem(PENDING_KEY);
    await removeItem(SESSION_STORAGE_KEY);
  }
  await AsyncStorage.setItem(INSTALLED, "1");
}
