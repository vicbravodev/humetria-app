import { requireOptionalNativeModule } from "expo";

import type { DayGlance } from "../../lib/glance";

/** The day on Android's home screen widget «Mi día» and the quick settings tile «Marcar» (`android/`). */
export interface AndroidGlanceModule {
  /** Keeps the day for the widget and the tile, and redraws them now. */
  show: (glance: DayGlance) => void;
}

/** Null on iOS, in Expo Go and in tests. */
export const AndroidGlance = requireOptionalNativeModule<AndroidGlanceModule>("AndroidGlance");
