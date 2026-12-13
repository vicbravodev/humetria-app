import { Stack } from "expo-router";

import { useTheme } from "../../lib/tokens";

/** The tabs, and what opens over them: marking is a step of Inicio, not a tab. */
export default function WorkerLayout() {
  const background = useTheme().background;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: background } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="mark" options={{ presentation: "transparentModal", animation: "fade", contentStyle: { backgroundColor: "transparent" } }} />
      <Stack.Screen name="mark-offline" options={{ presentation: "fullScreenModal" }} />
      <Stack.Screen name="agreement" options={{ presentation: "fullScreenModal" }} />
      <Stack.Screen name="correction" options={{ presentation: "modal" }} />
      <Stack.Screen name="dispute" options={{ presentation: "modal" }} />
      <Stack.Screen name="vacations/index" />
      <Stack.Screen name="vacations/[id]" />
      <Stack.Screen name="vacations/request" options={{ presentation: "modal" }} />
      <Stack.Screen name="expenses/index" />
      <Stack.Screen name="expenses/[id]" />
      <Stack.Screen name="expenses/capture" options={{ presentation: "fullScreenModal" }} />
      <Stack.Screen name="expenses/send" options={{ presentation: "modal" }} />
      <Stack.Screen name="expenses/advance" options={{ presentation: "modal" }} />
      <Stack.Screen name="expenses/pending" options={{ presentation: "modal" }} />
      <Stack.Screen name="onboarding/index" />
      <Stack.Screen name="onboarding/document" options={{ presentation: "modal" }} />
      <Stack.Screen name="onboarding/data" options={{ presentation: "modal" }} />
      <Stack.Screen name="onboarding/contract" />
      <Stack.Screen name="notices" />
      <Stack.Screen name="signatures/index" />
      <Stack.Screen name="signatures/[id]" />
    </Stack>
  );
}
