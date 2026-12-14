import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../../lib/components/Button";
import { Enter } from "../../lib/components/Motion";
import { Stamp } from "../../lib/components/Stamp";
import { stampParts } from "../../lib/day";
import { type, useTheme } from "../../lib/tokens";

const ANDROID = Platform.OS === "android";

interface SentStampProps {
  /** «Reembolso pedido», over the stamp. */
  title: string;
  /** The stamp's legend: «REEMBOLSO · PEDIDO». */
  top: string;
  /** What the stamp says to VoiceOver and TalkBack, before the hour: «Sello: reembolso pedido, $3,350.00». */
  label: string;
  at: Date;
  /** Whom it went from: the company, beside the date. */
  company: string | null;
  timezone: string;
  /** What it says under the stamp; null while it is still read (the words enter once they are known). */
  words: { body: string; after: string | null } | null;
  onDone: () => void;
}

/**
 * A step sent, as the stamp of Vacaciones (GV2Enviar, GV2Anticipo): it falls on the company's band with the hour it went, says
 * what went and what follows, and «Listo» closes it.
 */
export function SentStamp({ title, top, label, at, company, timezone, words, onDone }: SentStampProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const parts = stampParts(at, timezone);
  const bottom = (company === null ? parts.date : `${company} · ${parts.date}`).toUpperCase();
  return (
    <View style={[styles.page, { backgroundColor: theme.page }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 96 }} bounces={false}>
        <View style={[styles.band, { backgroundColor: theme.band, paddingTop: insets.top + (ANDROID ? 24 : 20) }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.onBand }]}>{title}</Text>
          <Stamp time={parts.time} top={top} bottom={bottom} ink={theme.onBand} size={224} label={`${label}, a las ${parts.time}`} />
        </View>
        {words === null ? null : (
          <Enter index={1}>
            <View style={styles.words}>
              <Text style={[styles.body, { color: theme.ink }]}>{words.body}</Text>
              {words.after === null ? null : <Text style={[styles.body, { color: theme.ink2 }]}>{words.after}</Text>}
            </View>
          </Enter>
        )}
      </ScrollView>
      <View style={[styles.foot, { bottom: insets.bottom + (ANDROID ? 16 : 8), left: ANDROID ? 16 : 20, right: ANDROID ? 16 : 20 }]}>
        <Button title="Listo" onPress={onDone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  band: { alignItems: "center", gap: 18, paddingHorizontal: 20, paddingBottom: 40 },
  title: { ...type.headline, textAlign: "center" },
  words: { paddingHorizontal: 24, paddingTop: 22, gap: 6 },
  body: { fontSize: 15, lineHeight: 20 },
  foot: { position: "absolute" },
});
