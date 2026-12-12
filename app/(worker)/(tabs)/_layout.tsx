import { NativeTabs } from "expo-router/native-tabs";
import { useEffect } from "react";

import { useBrand } from "../../../hooks/use-brand";
import { useExpenseSync } from "../../../hooks/use-expense-queue";
import { useHome } from "../../../hooks/use-home";
import { useOfflineSync } from "../../../hooks/use-offline";
import { useNotificationLinks } from "../../../hooks/use-notification-links";
import { usePushRegistration } from "../../../hooks/use-push-registration";
import { useSession } from "../../../hooks/use-session";
import { selectionFeel } from "../../../lib/feel";
import { pendingTotal } from "../../../lib/pending";
import { useTheme } from "../../../lib/tokens";

/** Liquid Glass on iOS and Material 3 on Android: the system draws the bar. */
export default function TabsLayout() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const { data } = useHome(session);
  useOfflineSync(session);
  useExpenseSync(session);
  useNotificationLinks();
  usePushRegistration(session, data !== undefined);
  const content = { backgroundColor: theme.page };
  const pending = data === undefined ? 0 : pendingTotal(data.sections);
  const company = data?.company;

  // Every answer of the server says the company's look: a change in the panel reaches the app at the next one.
  useEffect(() => {
    if (company !== undefined) void useBrand.getState().remember(company);
  }, [company]);

  // Android: the four labels always show (Material 3's navigation bar, canvas «barra con 4 etiquetas»); the active one sits
  // on the company's soft tone. Another tab ticks with the selection haptic; the bar draws its own symbol and pill motion.
  return (
    <NativeTabs tintColor={theme.primary} labelVisibilityMode="labeled" indicatorColor={theme.soft} screenListeners={{ tabPress: selectionFeel }}>
      <NativeTabs.Trigger name="index" contentStyle={content}>
        <NativeTabs.Trigger.Label>Hoy</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "clock", selected: "clock.fill" }} md="schedule" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="week" contentStyle={content}>
        <NativeTabs.Trigger.Label>Semana</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="pending" contentStyle={content}>
        <NativeTabs.Trigger.Label>Pendientes</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "tray", selected: "tray.fill" }} md="inbox" />
        {pending > 0 ? <NativeTabs.Trigger.Badge>{String(pending)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account" contentStyle={content}>
        <NativeTabs.Trigger.Label>Cuenta</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "person", selected: "person.fill" }} md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
