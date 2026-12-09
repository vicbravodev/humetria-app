import type { ReactNode } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { SlideInDown } from "react-native-reanimated";

import { Button } from "../../lib/components/Button";
import { Dialog } from "../../lib/components/Dialog";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import { Shake } from "../../lib/components/Motion";
import type { Confirmation } from "../../lib/mark-confirm";
import { biometricKind } from "../../lib/evidence-words";
import { distanceLabel, nearestZone } from "../../lib/geo";
import { enterPop, SPRING } from "../../lib/motion";
import type { Position, Zone } from "../../lib/punch";
import { fonts, radius, useTheme } from "../../lib/tokens";
import { useBiometricName } from "../../hooks/use-biometric-name";

/** A sheet at the bottom, over the page, as the canvas draws every step of Marcar. */
function Sheet({ children, live = false }: { children: ReactNode; live?: boolean }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const android = Platform.OS === "android";
  // iPhone: the floating sheet of iOS 26, 8 pt from the edges. Android: Material 3's, flush with the bottom.
  const shape = android
    ? { backgroundColor: theme.low, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingBottom: insets.bottom + 24, paddingHorizontal: 24 }
    : { backgroundColor: theme.card, borderRadius: radius.sheet, marginHorizontal: 8, marginBottom: Math.max(insets.bottom - 26, 8), paddingHorizontal: 22 };
  return (
    <Animated.View entering={SlideInDown.springify().stiffness(SPRING.spatial.stiffness).damping(SPRING.spatial.damping)} accessibilityLiveRegion={live ? "polite" : "none"} style={[styles.sheet, shape]}>
      <View style={[android ? styles.handle : styles.grabber, { backgroundColor: android ? theme.ink3 : theme.line }]} />
      {children}
    </Animated.View>
  );
}

/** The question before a mark easy to get wrong: the system's dialog, as the canvas draws it. */
export function ConfirmStep({ confirmation, onConfirm, onCancel }: { confirmation: Confirmation; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Dialog
      title={confirmation.title}
      body={confirmation.body}
      icon={confirmation.confirm === "Marcar mi regreso" ? ICONS.enter : ICONS.exit}
      buttons={[{ label: "Cancelar", onPress: onCancel }, { label: confirmation.confirm, onPress: onConfirm, primary: true }]}
    />
  );
}

type StepState = "ok" | "run" | "warn" | "todo";

/** One step of the verification, as the canvas draws it: its mark (check, spinner, amber, empty), what it is and how it goes. */
function Step({ icon, title, detail, state, last = false }: { icon: IconName; title: string; detail: string; state: StepState; last?: boolean }) {
  const theme = useTheme();
  const tone = state === "ok" ? theme.ok : state === "warn" ? theme.warn : theme.ink2;
  return (
    <View
      accessible
      accessibilityLabel={`${title}: ${detail}`}
      style={[styles.step, last ? null : { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line }]}
    >
      {state === "ok" ? (
        <Animated.View entering={enterPop()} style={[styles.mark, { backgroundColor: theme.ok }]}>
          <Icon name={ICONS.check} color="#FFFFFF" size={16} />
        </Animated.View>
      ) : state === "run" ? (
        <ActivityIndicator color={theme.acc} style={styles.mark} />
      ) : state === "warn" ? (
        <View style={[styles.mark, { backgroundColor: theme.warnBg }]}>
          <Icon name={ICONS.warn} color={theme.warn} size={16} />
        </View>
      ) : (
        <View style={[styles.mark, styles.empty, { borderColor: theme.line }]} />
      )}
      <View style={styles.stepText}>
        <Text style={[styles.stepTitle, { color: theme.ink }]}>{title}</Text>
        <Text style={[styles.stepDetail, { color: tone }]}>{detail}</Text>
      </View>
      <Icon name={icon} color={theme.ink3} size={22} />
    </View>
  );
}

/** What the position step says: the truth of the reading, never «Lista» without one. */
function locationStep(location: Exclude<VerifyingProps["location"], null>, zones: readonly Zone[]): { detail: string; state: StepState } {
  if (location === "searching") return { detail: "Buscando…", state: "run" };
  if (location === "none") return { detail: "Sin lectura: su marca irá sin ubicación", state: "warn" };
  const near = nearestZone(location, zones);
  if (near === null) return { detail: `Lista: precisión de ±${distanceLabel(Math.round(location.accuracy))}`, state: "ok" };
  return near.inside
    ? { detail: `Lista: a ${distanceLabel(near.meters)} del centro, en la zona`, state: "ok" }
    : { detail: `Lista: a ${distanceLabel(near.meters)} de la zona`, state: "warn" };
}

interface VerifyingProps {
  /** «salida a comer»: what is being marked, in words. */
  markName: string;
  withCode: boolean;
  location: "searching" | "none" | Position | null;
  zones: readonly Zone[];
}

/** «Marcando su salida a comer»: the code, the position and the key, each said as it truly goes, then the sending. */
export function VerifyingStep({ markName, withCode, location, zones }: VerifyingProps) {
  const theme = useTheme();
  const biometric = useBiometricName();
  const kind = biometricKind(biometric);
  const located = location === null ? null : locationStep(location, zones);
  return (
    <Sheet live>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>{`Marcando su ${markName}`}</Text>
      <View>
        {withCode ? <Step icon={ICONS.qr} title="Código del centro" detail="Leído" state="ok" /> : null}
        {located === null ? null : <Step icon={ICONS.pin} title="Su ubicación" detail={located.detail} state={located.state} />}
        <Step icon={kind === "face" ? ICONS.faceid : kind === "finger" ? ICONS.fingerprint : ICONS.pinCode} title="Que es usted" detail={`Esperando ${biometric}…`} state="run" />
        <Step icon={ICONS.send} title="Envío" detail="Al terminar lo anterior" state="todo" last />
      </View>
      <Text style={[styles.hint, { color: theme.ink2 }]}>Cada paso se palomea con una vibración suave.</Text>
    </Sheet>
  );
}

export function RefusedStep({ message, onBack }: { message: string; onBack: () => void }) {
  const theme = useTheme();
  return (
    <Sheet>
      <Shake style={styles.words}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>No se registró la marca</Text>
        <Text style={[styles.body, { color: theme.foreground }]}>{message}</Text>
      </Shake>
      <Button title="Volver" onPress={onBack} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingTop: 10, paddingBottom: 24, gap: 12 },
  grabber: { alignSelf: "center", width: 36, height: 5, borderRadius: 3 },
  handle: { alignSelf: "center", width: 32, height: 4, borderRadius: 2, marginTop: 2 },
  title: Platform.OS === "android" ? { fontSize: 24, lineHeight: 32, marginTop: 12 } : { fontSize: 22, lineHeight: 28, fontWeight: "700", marginTop: 12 },
  words: { gap: 12 },
  body: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular },
  step: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64 },
  mark: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  empty: { borderWidth: 2 },
  stepText: { flex: 1, paddingVertical: 8 },
  stepTitle: { fontSize: Platform.OS === "android" ? 16 : 17, lineHeight: 22, fontWeight: Platform.OS === "android" ? "500" : "600" },
  stepDetail: { fontSize: 14, lineHeight: 19 },
  hint: { fontSize: 14, fontFamily: fonts.regular },
});
