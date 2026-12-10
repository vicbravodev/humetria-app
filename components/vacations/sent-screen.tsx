import { router } from "expo-router";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../lib/components/Button";
import { Enter } from "../../lib/components/Motion";
import { Stamp } from "../../lib/components/Stamp";
import { type, useTheme } from "../../lib/tokens";
import { sentWords } from "../../lib/vacation-words";
import type { LeaveRequest, Vacations } from "../../lib/vacations";

const ANDROID = Platform.OS === "android";

/** «Solicitud enviada»: the days asked fall as a stamp on the company's band, and who answers next. */
export function SentScreen({ request, before, after }: { request: LeaveRequest; before: Vacations; after: Vacations | null }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const words = sentWords(request, before, after);
  return (
    <View style={[styles.page, { backgroundColor: theme.page }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 96 }} bounces={false}>
        <View style={[styles.band, { backgroundColor: theme.band, paddingTop: insets.top + (ANDROID ? 24 : 20) }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.onBand }]}>Solicitud enviada</Text>
          <Stamp time={words.time} top={words.top} bottom={words.bottom} ink={theme.onBand} size={224} label={words.label} />
        </View>
        <Enter index={1}>
          <View style={styles.words}>
            <Text style={[styles.head, { color: theme.ink }]}>La verá quien la aprueba</Text>
            <Text style={[styles.body, { color: theme.ink2 }]}>{words.body}</Text>
          </View>
        </Enter>
      </ScrollView>
      <View style={[styles.foot, { bottom: insets.bottom + (ANDROID ? 16 : 8), left: ANDROID ? 16 : 20, right: ANDROID ? 16 : 20 }]}>
        <Button title="Listo" onPress={() => { router.back(); }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  band: { alignItems: "center", gap: 18, paddingHorizontal: 20, paddingBottom: 40 },
  title: { ...type.headline, textAlign: "center" },
  words: { paddingHorizontal: 24, paddingTop: 22, gap: 6 },
  head: { fontSize: 22, lineHeight: 28, fontWeight: ANDROID ? "400" : "700" },
  body: { fontSize: 15, lineHeight: 20 },
  foot: { position: "absolute" },
});
