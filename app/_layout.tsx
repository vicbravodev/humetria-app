import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";

import { useFreshUpdate } from "../hooks/use-fresh-update";
import { keepPortrait } from "../hooks/use-turnable";
import { useSession } from "../hooks/use-session";
import { restoreBrand } from "../hooks/use-brand";
import { restoreLook } from "../lib/appearance";
import { defineArrivalReminder } from "../lib/arrival";
import { defineOfflineDelivery } from "../lib/offline/background";

defineOfflineDelivery();
defineArrivalReminder();
void keepPortrait();

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient());
  const [hydrated, setHydrated] = useState(false);
  const session = useSession((state) => state.session);
  const loadFromStorage = useSession((state) => state.loadFromStorage);
  useFreshUpdate();

  useEffect(() => {
    // The person's appearance and the company's look before the first screen, so neither flashes in another.
    void Promise.all([loadFromStorage(), restoreLook(), restoreBrand()]).then(() => {
      setHydrated(true);
    });
  }, [loadFromStorage]);

  if (!hydrated) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={session === null}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={session !== null}>
          <Stack.Screen name="(worker)" />
        </Stack.Protected>
      </Stack>
    </QueryClientProvider>
  );
}
