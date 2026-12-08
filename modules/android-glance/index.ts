import { requireOptionalNativeModule } from "expo";

import type { DayGlance } from "../../lib/glance";

/** The day on Android's home screen widget «Mi día» and the quick settings tile «Marcar» (`android/`). */
export interface AndroidGlanceModule {
  /** Keeps the day for the widget and the tile, and redraws them now. */
  show: (glance: DayGlance) => void;
  /** Whether the phone shows Live Updates: Android 16 (API 36) and later. */
  liveUpdates: () => boolean;
  /** The open day as a Live Update: a chip with the time in the status bar, and on the locked screen. */
  showLive: (glance: DayGlance) => void;
  hideLive: () => void;
}

/** Null on iOS, in Expo Go and in tests. */
export const AndroidGlance = requireOptionalNativeModule<AndroidGlanceModule>("AndroidGlance");
