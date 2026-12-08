import PendingScreen from "../../../components/pending/pending-screen";
import { FocusFade } from "../../../lib/components/Motion";

/** Pendientes: its page enters each time the tab comes to the front. */
export default function PendientesTab() {
  return (
    <FocusFade>
      <PendingScreen />
    </FocusFade>
  );
}
