import type { DayGlance } from "../lib/glance";
import { AndroidGlance } from "../modules/android-glance";

/**
 * On Android «Mi día» is the app's own widget and the quick settings tile «Marcar» (modules/android-glance), never the iOS one
 * of expo-widgets, which does not exist there and closed the app.
 */
const DayWidget = {
  show: (props: DayGlance): void => {
    AndroidGlance?.show(props);
  },
};

export default DayWidget;
