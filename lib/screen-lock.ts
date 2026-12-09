import { SecurityLevel } from "expo-local-authentication";

/**
 * Android without a screen lock lets the key be made and then fails to open it («No pudimos confirmar su identidad»): the lock
 * is asked for first. An iPhone is never stopped here.
 */
export function needsScreenLock(platform: string, level: SecurityLevel): boolean {
  return platform === "android" && level === SecurityLevel.NONE;
}
