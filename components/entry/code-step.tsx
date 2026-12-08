import { useRef } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, type TextInputInstance, View } from "react-native";

import { Button } from "../../lib/components/Button";
import { codeSlots, isCompleteInvitation } from "../../lib/invitation-code";
import { fonts, useTheme } from "../../lib/tokens";
import { EntryPage } from "./entry-page";
import { EntryProblem } from "./entry-problem";

interface CodeStepProps {
  value: string;
  loading: boolean;
  problem: string | null;
  onChange: (value: string) => void;
  onContinue: () => void;
  onBack: () => void;
}

/** The 8 letters of the invitation, each in its box; the dash is the app's. A pasted link also serves. */
export function CodeStep({ value, loading, problem, onChange, onContinue, onBack }: CodeStepProps) {
  const theme = useTheme();
  const input = useRef<TextInputInstance>(null);
  const slots = codeSlots(value);

  return (
    <EntryPage
      title="Su código"
      subtitle="Se lo dio Recursos Humanos. Son 8 letras y números."
      onBack={onBack}
      footer={<Button title={loading ? "Un momento…" : "Continuar"} disabled={loading || !isCompleteInvitation(value)} onPress={onContinue} />}
    >
      <Pressable accessible={false} onPress={() => input.current?.focus()} style={[styles.card, { backgroundColor: theme.card }]}>
        <View accessible={false} style={styles.boxes}>
          {slots.flatMap((letter, index) => [
            ...(index === 4 ? [<Text key="dash" style={[styles.dash, { color: theme.mutedForeground }]}>–</Text>] : []),
            <Text key={index} testID="code-box" style={[styles.box, { borderColor: theme.border, backgroundColor: theme.background, color: theme.foreground }]}>{letter}</Text>,
          ])}
        </View>
        <TextInput
          ref={input}
          accessibilityLabel="Código o enlace de invitación"
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          // Without the keyboard's suggestions: a code is not a word.
          keyboardType={Platform.OS === "android" ? "visible-password" : "ascii-capable"}
          autoFocus
          editable={!loading}
          onChangeText={onChange}
          onSubmitEditing={onContinue}
          textContentType="oneTimeCode"
          value={value}
          style={styles.hidden}
        />
        <Text style={[styles.once, { color: theme.mutedForeground }]}>Sirve una sola vez.</Text>
      </Pressable>
      <EntryProblem problem={problem} />
    </EntryPage>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 26, padding: 18, gap: 14 },
  // Eight boxes and the dash share the card's width: on a narrow phone they shrink instead of leaving the card.
  boxes: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 5 },
  box: { flex: 1, maxWidth: 34, height: 50, borderRadius: 14, borderWidth: 1, textAlign: "center", lineHeight: 48, fontSize: 22, fontFamily: fonts.semibold, overflow: "hidden" },
  dash: { fontSize: 22, flexShrink: 0 },
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0 },
  once: { textAlign: "center", fontSize: 14, fontFamily: fonts.regular },
});
