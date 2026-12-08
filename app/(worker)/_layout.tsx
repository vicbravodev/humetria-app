import { Stack } from "expo-router";

/** The tabs, and what opens over them: marking is a step of Inicio, not a tab. */
export default function WorkerLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="mark" options={{ presentation: "transparentModal", animation: "fade" }} />
      <Stack.Screen name="mark-offline" options={{ presentation: "fullScreenModal" }} />
      <Stack.Screen name="agreement" options={{ presentation: "fullScreenModal" }} />
      <Stack.Screen name="correction" options={{ presentation: "modal" }} />
      <Stack.Screen name="dispute" options={{ presentation: "modal" }} />
      <Stack.Screen name="vacations/index" />
      <Stack.Screen name="vacations/[id]" />
      <Stack.Screen name="vacations/request" options={{ presentation: "modal" }} />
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
