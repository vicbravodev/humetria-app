import type { ReactNode } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { Shake } from "../../lib/components/Motion";
import type { Confirmation } from "../../lib/mark-confirm";
import { fonts, useTheme } from "../../lib/tokens";

const ARCH = "M10 49V33A22 22 0 0 1 54 33V49";
const ARCH_LENGTH = 16 * 2 + Math.PI * 22;

/** A sheet at the bottom, over the page, as the canvas draws every step of Marcar. */
function Sheet({ children, live = false }: { children: ReactNode; live?: boolean }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityLiveRegion={live ? "polite" : "none"}
      style={[styles.sheet, { backgroundColor: theme.card, borderRadius: Platform.OS === "android" ? 28 : 40, marginBottom: Math.max(insets.bottom - 26, 8) }]}
    >
      <View style={[styles.grabber, { backgroundColor: theme.separator }]} />
      {children}
    </View>
  );
}

function Hours({ hours }: { hours: NonNullable<Confirmation["hours"]> }) {
  const theme = useTheme();
  const filled = Math.min(1, Math.max(0, hours.share)) * ARCH_LENGTH;
  return (
    <View style={[styles.hours, { backgroundColor: Platform.OS === "android" ? theme.container : theme.background }]}>
      <Svg width={64} height={46} viewBox="0 5 64 46">
        <Path d={ARCH} fill="none" stroke={theme.separator} strokeWidth={7} strokeLinecap="round" />
        {filled > 0 ? <Path d={ARCH} fill="none" stroke={theme.primary} strokeWidth={7} strokeLinecap="round" strokeDasharray={[filled, ARCH_LENGTH]} /> : null}
      </Svg>
      <View style={styles.hoursText}>
        <Text style={[styles.worked, { color: theme.foreground }]}>{hours.worked}</Text>
        <Text style={[styles.rest, { color: theme.mutedForeground }]}>
          {`${hours.rest} `}
          <Text style={[styles.remaining, { color: theme.foreground }]}>{hours.remaining}</Text>
        </Text>
      </View>
    </View>
  );
}

export function ConfirmStep({ confirmation, onConfirm, onCancel }: { confirmation: Confirmation; onConfirm: () => void; onCancel: () => void }) {
  const theme = useTheme();
  return (
    <Sheet>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>{confirmation.title}</Text>
      {confirmation.hours !== undefined ? <Hours hours={confirmation.hours} /> : null}
      <Text style={[styles.body, { color: theme.mutedForeground }]}>{confirmation.body}</Text>
      <Button title={confirmation.confirm} onPress={onConfirm} />
      <Button title="No, volver" kind="secondary" onPress={onCancel} />
    </Sheet>
  );
}

function Check({ label, state, last = false }: { label: string; state: "done" | "working"; last?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.check, last ? null : { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.separator }]}>
      {state === "done" ? (
        <View style={[styles.dot, { backgroundColor: theme.primary }]}>
          <Icon name={ICONS.check} color={theme.primaryForeground} size={15} />
        </View>
      ) : (
        <ActivityIndicator color={theme.primary} style={styles.dotBox} />
      )}
      <Text style={[styles.checkLabel, { color: theme.foreground }]}>{label}</Text>
      <Text style={[styles.checkState, { color: theme.mutedForeground }]}>{state === "done" ? "Listo" : "Buscando…"}</Text>
    </View>
  );
}

export function VerifyingStep({ withCode, located }: { withCode: boolean; located: boolean | null }) {
  const theme = useTheme();
  return (
    <Sheet live>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>Verificando</Text>
      <View>
        {withCode ? <Check label="Código del centro" state="done" /> : null}
        <Check label="Su ubicación" state={located === null ? "working" : "done"} />
        <Check label="Su llave" state="working" last />
      </View>
      <Text style={[styles.hint, { color: theme.mutedForeground }]}>Cada paso se palomea con una vibración suave.</Text>
    </Sheet>
  );
}

/** No position came in time: the person searches again or marks without one, knowing it is told. */
export function UnlocatedStep({ onRetry, onWithout }: { onRetry: () => void; onWithout: () => void }) {
  const theme = useTheme();
  return (
    <Sheet live>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>No encontramos su ubicación</Text>
      <Text style={[styles.body, { color: theme.foreground }]}>
        Su teléfono no la dio a tiempo. Salga a un lugar abierto o espere unos segundos e intente de nuevo. Si marca sin
        ubicación, la marca se guarda señalada sin ubicación.
      </Text>
      <Button title="Intentar de nuevo" onPress={onRetry} />
      <Button title="Marcar sin ubicación" kind="secondary" onPress={onWithout} />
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
  sheet: { paddingTop: 10, paddingHorizontal: 20, paddingBottom: 24, gap: 12, marginHorizontal: 8 },
  grabber: { alignSelf: "center", width: 36, height: 5, borderRadius: 3 },
  title: { fontSize: 22, fontFamily: fonts.semibold, marginTop: 6 },
  words: { gap: 12 },
  body: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular },
  hours: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 22 },
  hoursText: { flex: 1 },
  worked: { fontSize: 30, lineHeight: 34, fontFamily: fonts.semibold, letterSpacing: -0.3 },
  rest: { fontSize: 15, lineHeight: 20, fontFamily: fonts.regular },
  remaining: { fontFamily: fonts.semibold },
  check: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 },
  dot: { width: 26, height: 26, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  dotBox: { width: 26, height: 26 },
  checkLabel: { flex: 1, fontSize: 17, fontFamily: fonts.regular },
  checkState: { fontSize: 15, fontFamily: fonts.regular },
  hint: { fontSize: 14, fontFamily: fonts.regular },
});
