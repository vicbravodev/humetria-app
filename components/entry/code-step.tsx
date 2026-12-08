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
          {slots.map((letter, index) => (
            <View key={index} style={styles.slot}>
              {index === 4 ? <Text style={[styles.dash, { color: theme.mutedForeground }]}>–</Text> : null}
              <Text testID="code-box" style={[styles.box, { borderColor: theme.border, backgroundColor: theme.background, color: theme.foreground }]}>{letter}</Text>
            </View>
          ))}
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
  boxes: { flexDirection: "row", justifyContent: "center", gap: 6 },
  slot: { flexDirection: "row", alignItems: "center", gap: 6 },
  box: { width: 34, height: 50, borderRadius: 14, borderWidth: 1, textAlign: "center", lineHeight: 48, fontSize: 22, fontFamily: fonts.semibold, overflow: "hidden" },
  dash: { fontSize: 22 },
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0 },
  once: { textAlign: "center", fontSize: 14, fontFamily: fonts.regular },
});
