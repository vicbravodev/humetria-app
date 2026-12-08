import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useFlash } from "../flash";
import { fonts, useTheme } from "../tokens";

const SHOWN_MS = 4_000;

/** The notice a finished step left (`useFlash`), on top of the page for 4 seconds. */
export function FlashBanner() {
  const theme = useTheme();
  const message = useFlash((state) => state.message);
  const dismiss = useFlash((state) => state.dismiss);

  useEffect(() => {
    if (message === null) return undefined;
    const timer = setTimeout(dismiss, SHOWN_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [message, dismiss]);

  if (message === null) return null;
  return (
    <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: theme.warning }]}>
      <Text style={[styles.title, { color: theme.warningForeground }]}>{message.title}</Text>
      <Text style={[styles.body, { color: theme.warningForeground }]}>{message.body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, gap: 2 },
  title: { fontSize: 15, fontFamily: fonts.semibold },
  body: { fontSize: 15, fontFamily: fonts.regular },
});
