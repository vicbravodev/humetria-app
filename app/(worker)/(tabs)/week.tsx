import WeekScreen from "../../../components/week/week-screen";
import { FocusFade } from "../../../lib/components/Motion";

/** Semana: its page enters each time the tab comes to the front. */
export default function SemanaTab() {
  return (
    <FocusFade>
      <WeekScreen />
    </FocusFade>
  );
}
