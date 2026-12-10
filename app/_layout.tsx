import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { useColorScheme } from "react-native";

import { useFreshUpdate } from "../hooks/use-fresh-update";
import { keepPortrait } from "../hooks/use-turnable";
import { useSession } from "../hooks/use-session";
import { restoreBrand } from "../hooks/use-brand";
import { listenToAppFocus } from "../lib/app-focus";
import { restoreLook } from "../lib/appearance";
import { forgetPreviousInstall } from "../lib/fresh-install";
import { defineArrivalReminder } from "../lib/arrival";
import { navigationTheme } from "../lib/navigation-theme";
import { defineOfflineDelivery } from "../lib/offline/background";
import { showNoticesWhileOpen } from "../lib/push";
import { useTheme } from "../lib/tokens";

listenToAppFocus();
defineOfflineDelivery();
defineArrivalReminder();
showNoticesWhileOpen();
void keepPortrait();

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient());
  const [hydrated, setHydrated] = useState(false);
  const session = useSession((state) => state.session);
  const loadFromStorage = useSession((state) => state.loadFromStorage);
  useFreshUpdate();
  const theme = useTheme();
  const scheme = useColorScheme() === "dark" ? "dark" : "light";

  useEffect(() => {
    // The person's appearance and the company's look before the first screen, so neither flashes in another.
    void Promise.all([forgetPreviousInstall().then(loadFromStorage), restoreLook(), restoreBrand()]).then(() => {
      setHydrated(true);
    });
  }, [loadFromStorage]);

  if (!hydrated) return null;

  return (
    <QueryClientProvider client={queryClient}>
      {/* The navigator paints the app's background between screens, never its own white (it flashed in dark mode). */}
      <ThemeProvider value={navigationTheme(scheme, theme)}>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
          <Stack.Protected guard={session === null}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={session !== null}>
            <Stack.Screen name="(worker)" />
          </Stack.Protected>
        </Stack>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
