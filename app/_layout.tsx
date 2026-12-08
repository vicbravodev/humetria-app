import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";

import { keepPortrait } from "../hooks/use-turnable";
import { useSession } from "../hooks/use-session";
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

  useEffect(() => {
    void loadFromStorage().then(() => {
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
