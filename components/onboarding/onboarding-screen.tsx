import { router } from "expo-router";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useOnboarding } from "../../hooks/use-onboarding";
import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { LoadState } from "../../lib/components/LoadState";
import { Enter } from "../../lib/components/Motion";
import { Screen } from "../../lib/components/Screen";
import { onboardingNext, onboardingSteps, type OnboardingStep, type StepState } from "../../lib/onboarding-steps";
import { radius, useTheme } from "../../lib/tokens";

const ANDROID = Platform.OS === "android";

/** The sign of a step: a green check, amber for what came back, a ring to do, a dashed ring for what waits on RH. */
function Mark({ state }: { state: StepState }) {
  const theme = useTheme();
  switch (state) {
    case "ok":
      return (
        <View style={[styles.mark, { backgroundColor: theme.ok }]}>
          <Icon name={ICONS.done} color="#FFFFFF" size={14} />
        </View>
      );
    case "warn":
      return (
        <View style={[styles.mark, { backgroundColor: theme.warnBg }]}>
          <Icon name={ICONS.warn} color={theme.warn} size={15} />
        </View>
      );
    case "todo":
      return <View style={[styles.mark, styles.ring, { borderColor: theme.ink2 }]} />;
    case "wait":
      return <View style={[styles.mark, styles.ring, { borderColor: theme.ink3, borderStyle: "dashed" }]} />;
  }
}

function Step({ step, last }: { step: OnboardingStep; last: boolean }) {
  const theme = useTheme();
  const color = { ok: theme.ok, todo: theme.ink2, warn: theme.warn, wait: theme.ink3 }[step.state];
  const content = (
    <>
      <Mark state={step.state} />
      <View style={styles.words}>
        <Text style={[styles.title, { color: theme.ink }]}>{step.title}</Text>
        <Text style={[styles.line, { color }]}>{step.line}</Text>
      </View>
      {step.opens !== null && step.state !== "ok" ? <Icon name={ICONS.chevron} color={theme.ink3} size={16} /> : null}
    </>
  );
  const rowStyle = [styles.row, last ? null : { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line }];
  const opens = step.opens;
  if (opens === null) return <View accessible style={rowStyle}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${step.title}, ${step.line}`}
      android_ripple={{ color: theme.line }}
      onPress={() => {
        router.push(opens);
      }}
      style={({ pressed }) => [rowStyle, pressed && !ANDROID ? { opacity: 0.6 } : null]}
    >
      {content}
    </Pressable>
  );
}

/** «Mi ingreso»: the data, each document and the contract in one list; the first thing to do waits at the bottom. */
export default function OnboardingScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useOnboarding(session);

  if (data === undefined) {
    return (
      <LoadState
        error={error}
        onRetry={() => void refetch()}
        onBack={() => { router.back(); }}
        absent={{ title: "No tiene un ingreso en curso", detail: "Cuando Recursos Humanos abra su expediente, lo verá aquí." }}
      />
    );
  }
  const steps = onboardingSteps(data);
  const next = onboardingNext(steps);

  return (
    <View style={styles.page}>
      <Screen
        title="Mi ingreso"
        subtitle={`${String(data.progress.ready)} de ${String(data.progress.total)} listos. Recursos Humanos revisa cada documento.`}
        onBack={() => {
          router.back();
        }}
        onRefresh={refetch}
      >
        <Enter index={0}>
          <View style={[styles.card, { backgroundColor: theme.card, borderRadius: ANDROID ? 20 : radius.card }]}>
            {steps.map((step, index) => (
              <Step key={step.key} step={step} last={index === steps.length - 1} />
            ))}
          </View>
        </Enter>
      </Screen>
      {next === null ? null : (
        <View style={[styles.foot, { bottom: insets.bottom + (ANDROID ? 16 : 8), left: ANDROID ? 16 : 20, right: ANDROID ? 16 : 20 }]}>
          <Button
            title={next.label}
            onPress={() => {
              router.push(next.opens);
            }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  card: { paddingHorizontal: 16, paddingVertical: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingVertical: 8 },
  mark: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  ring: { borderWidth: 2 },
  words: { flex: 1 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: "500" },
  line: { fontSize: 14, lineHeight: 19 },
  foot: { position: "absolute" },
});
