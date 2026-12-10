import { useEffect, useRef } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, type TextInputInstance, View } from "react-native";

import { Button } from "../../lib/components/Button";
import { Shake } from "../../lib/components/Motion";
import { failureFeel } from "../../lib/feel";
import { Note } from "../../lib/components/Note";
import { codeSlots, isCompleteInvitation } from "../../lib/invitation-code";
import { fonts, useTheme } from "../../lib/tokens";
import { EntryPage } from "./entry-page";
import { EntryProblem } from "./entry-problem";

interface CodeStepProps {
  value: string;
  loading: boolean;
  problem: string | null;
  /** The company whose invitation the code is, once checked. */
  valid: string | null;
  onChange: (value: string) => void;
  onContinue: () => void;
  onBack: () => void;
}

/** The 8 letters of the invitation, each in its box; the dash is the app's. A pasted link also serves. */
export function CodeStep({ value, loading, problem, valid, onChange, onContinue, onBack }: CodeStepProps) {
  const theme = useTheme();
  const input = useRef<TextInputInstance>(null);
  const slots = codeSlots(value);
  // The box that takes the next letter, ringed in the accent; none once all eight are in.
  const filled = slots.filter((slot) => slot !== "").length;
  const cursor = filled < slots.length ? filled : -1;
  // A code that does not serve: the boxes shake and the hand feels the error.
  useEffect(() => {
    if (problem !== null) failureFeel();
  }, [problem]);

  return (
    <EntryPage
      title="Su código"
      subtitle="Se lo dio Recursos Humanos. Son 8 letras y números; sirve una sola vez."
      onBack={onBack}
      footer={<Button title={loading ? "Un momento…" : "Continuar"} disabled={loading || !isCompleteInvitation(value)} onPress={onContinue} />}
    >
      <Pressable accessible={false} onPress={() => input.current?.focus()}>
        <Shake key={problem ?? "fine"} still={problem === null} style={styles.boxes}>
          {slots.flatMap((letter, index) => [
            ...(index === 4 ? [<View key="gap" style={styles.gap} />] : []),
            <Text
              key={index}
              testID="code-box"
              style={[
                styles.box,
                {
                  backgroundColor: theme.card,
                  color: theme.ink,
                  borderColor: problem !== null ? theme.danger : index === cursor ? theme.acc : theme.line,
                  borderWidth: index === cursor || problem !== null ? 2 : StyleSheet.hairlineWidth * 2,
                },
              ]}
            >
              {letter}
            </Text>,
          ])}
        </Shake>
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
      </Pressable>
      {valid === null ? null : <Note kind="ok" icon="check">{`Código válido: es la invitación de ${valid}.`}</Note>}
      <EntryProblem problem={problem} />
    </EntryPage>
  );
}

const styles = StyleSheet.create({
  // Eight boxes in two groups of four share the width: on a narrow phone they shrink instead of leaving the page.
  boxes: { flexDirection: "row", alignItems: "center", gap: 6 },
  gap: { width: 8 },
  box: { flex: 1, height: 58, borderRadius: 12, textAlign: "center", lineHeight: 56, fontSize: 26, fontFamily: fonts.bold, overflow: "hidden" },
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0 },
});
