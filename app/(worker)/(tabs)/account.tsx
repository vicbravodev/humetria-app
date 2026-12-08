import AccountScreen from "../../../components/account/account-screen";
import { FocusFade } from "../../../lib/components/Motion";

/** Cuenta: its page enters each time the tab comes to the front. */
export default function CuentaTab() {
  return (
    <FocusFade>
      <AccountScreen />
    </FocusFade>
  );
}
