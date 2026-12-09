import { Stack } from "expo-router";

import { useTheme } from "../../lib/tokens";

export default function AuthLayout() {
  const background = useTheme().background;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: background } }} />;
}
