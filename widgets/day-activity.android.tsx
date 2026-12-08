import type { DayActivityHandle } from "./day-activity";

/** Android has no Live Activity: the day goes in the ongoing notification (lib/glance.ts). Nothing is created here. */
const DayActivity = {
  start: (): DayActivityHandle => ({ update: () => Promise.resolve(), end: () => Promise.resolve() }),
  getInstances: (): DayActivityHandle[] => [],
};

export default DayActivity;
