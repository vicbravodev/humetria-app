import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The steps of a page of entering, at the bottom where the thumb reaches. */
export function EntryFooter({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>{children}</View>;
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 10 },
});
