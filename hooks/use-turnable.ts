import { lockAsync, OrientationLock, unlockAsync } from "expo-screen-orientation";
import { useEffect } from "react";

/** The app stands upright; only the signature pad lets the phone turn sideways, for a wider stroke. */
export async function keepPortrait(): Promise<void> {
  try {
    await lockAsync(OrientationLock.PORTRAIT_UP);
  } catch {
    // A phone that cannot lock keeps whatever the system decides.
  }
}

/** While `active`, the phone may turn sideways; when it stops or the screen goes, it stands up again. */
export function useTurnable(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    void unlockAsync().catch(() => undefined);
    return () => {
      void keepPortrait();
    };
  }, [active]);
}
