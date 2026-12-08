import HomeScreen from "../../../components/home/home-screen";
import { FocusFade } from "../../../lib/components/Motion";

/** Hoy: its page enters each time the tab comes to the front. */
export default function HoyTab() {
  return (
    <FocusFade rise={false}>
      <HomeScreen />
    </FocusFade>
  );
}
