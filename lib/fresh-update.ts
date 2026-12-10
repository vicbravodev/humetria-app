import * as Updates from "expo-updates";

/** Back in the app after this long away, an update that arrived meanwhile is applied before the person touches anything. */
export const AWAY_LONG_ENOUGH_MS = 15 * 60_000;

/** How long the return waits for the update; past it the person goes in and the update lands at the next launch. */
export const CHECK_WAIT_MS = 5_000;

/** The few calls of expo-updates the app uses, behind an interface so the logic is tested without a native build. */
export interface Updater {
  /** False in development and in Expo Go, where expo-updates does nothing. */
  enabled: boolean;
  /** Whether the channel has an update for this build's native fingerprint, or orders going back to the build's own. */
  check: () => Promise<boolean>;
  /** Downloads it; true when it is not what already runs. */
  download: () => Promise<boolean>;
  /** Restarts the JavaScript into the update; the session, the phone's key and the offline marks stay where they are. */
  restart: () => Promise<void>;
}

export type FreshUpdateOutcome = "restarted" | "current" | "off" | "slow" | "failed";

export function awayLongEnough(leftAt: number | null, now: number): boolean {
  return leftAt !== null && now - leftAt >= AWAY_LONG_ENOUGH_MS;
}

async function downloadNew(updater: Updater): Promise<boolean> {
  return (await updater.check()) && (await updater.download());
}


/**
 * Applies an update that is already waiting, never holding the person: no update, no connection or a slow one, and the app
 * stays as it is (expo-updates keeps downloading in the background and the update starts at the next launch).
 */
export async function applyFreshUpdate(updater: Updater, waitMs: number = CHECK_WAIT_MS): Promise<FreshUpdateOutcome> {
  if (!updater.enabled) return "off";
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<"slow">((resolve) => {
    timer = setTimeout(() => {
      resolve("slow");
    }, waitMs);
  });
  try {
    const result = await Promise.race([downloadNew(updater), slow]);
    if (result === "slow") return "slow";
    if (!result) return "current";
    await updater.restart();
    return "restarted";
  } catch {
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}

/** The code this launch runs: the one the store build carries (embedded) or an update over the air, and when it was published. */
export interface Launch {
  enabled: boolean;
  embedded: boolean;
  createdAt: Date | null;
}

export function currentLaunch(): Launch {
  return { enabled: Updates.isEnabled && !__DEV__, embedded: Updates.isEmbeddedLaunch, createdAt: Updates.createdAt };
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «actualizada el 10 dic, 17:05» in the phone's time, or "" when it runs the store build's own code: Cuenta shows it. */
export function runningUpdate(launch: Launch): string {
  const at = launch.createdAt;
  if (!launch.enabled || launch.embedded || at === null) return "";
  const time = `${String(at.getHours())}:${String(at.getMinutes()).padStart(2, "0")}`;
  return `actualizada el ${String(at.getDate())} ${MONTHS[at.getMonth()] ?? ""}, ${time}`;
}

export const expoUpdater: Updater = {
  enabled: Updates.isEnabled && !__DEV__,
  check: async () => {
    const result = await Updates.checkForUpdateAsync();
    return result.isAvailable || result.isRollBackToEmbedded;
  },
  download: async () => (await Updates.fetchUpdateAsync()).isNew,
  restart: () => Updates.reloadAsync(),
};
