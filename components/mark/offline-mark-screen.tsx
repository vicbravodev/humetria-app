import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { offlineFor, refreshOffline } from "../../hooks/use-offline";
import { useSession } from "../../hooks/use-session";
import { successFeel } from "../../lib/feel";
import { readDevice } from "../../lib/auth";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { useFlash } from "../../lib/flash";
import { locate } from "../../lib/mark-flow";
import { LOCATION_DENIED, refusalMessage } from "../../lib/mark-messages";
import { positionOf } from "../../lib/offline/challenge";
import { prepareMark, type NotReady } from "../../lib/offline/offline-mark";
import { signOffline } from "../../lib/offline/remote";
import { LOSS_WARNING, markLine, SAVED_BODY, SAVED_TITLE } from "../../lib/offline/words";
import { type Position, qrCodeFrom } from "../../lib/punch";
import { cancelRemindersFor } from "../../lib/reminders";
import { spacing, useTheme } from "../../lib/tokens";
import type { NextMark, WorkerSession } from "../../types/worker";
import { ScanStep } from "./scan-step";

const TYPES: readonly NextMark[] = ["start", "break_start", "break_end", "end"];
/** «Marcar …», over the camera. */
const MARK_WORDS: Record<NextMark, string> = { start: "entrada", break_start: "salida a comer", break_end: "regreso", end: "salida" };

const NOT_READY: Record<NotReady, string> = {
  "no-context": "Este teléfono aún no puede marcar sin internet. Ábralo una vez con internet.",
  disabled: "Su empresa no permite marcar sin internet. Marque cuando tenga conexión.",
  agreement: "Primero firme su acuerdo de registro, con internet.",
  tickets: "Se acabaron sus permisos para marcar sin internet. Abra la app con internet para recibir más.",
};

/** `settings`: the way out is in Ajustes; `retry`: another try may find the position. */
type Phase =
  | { kind: "starting" }
  | { kind: "scan"; problem: string | null }
  | { kind: "saving" }
  | { kind: "saved"; line: string }
  | { kind: "stopped"; message: string; settings?: boolean; retry?: boolean };

const DISPLAY_ZONE = "America/Mexico_City";

function useOfflineMark(session: WorkerSession, type: NextMark, readQr: string | null) {
  const flash = useFlash((state) => state.show);
  const [phase, setPhase] = useState<Phase>({ kind: "starting" });

  const lastQr = useRef<string | null>(readQr);

  async function save(qr: string | null) {
    lastQr.current = qr;
    setPhase({ kind: "saving" });
    const store = offlineFor(session.slug);
    const context = await store.context();
    const device = await readDevice();
    if (device === null) {
      setPhase({ kind: "stopped", message: NOT_READY["no-context"] });
      return;
    }
    let position: Position | null = null;
    // No mark is kept without its position, with a connection or without (Victor, 2026-12-10): remote work alone gives none.
    if (context !== null && !context.remote) {
      const found = await locate();
      if (found.kind !== "found") {
        setPhase(found.kind === "denied"
          ? { kind: "stopped", message: LOCATION_DENIED, settings: true, retry: true }
          : { kind: "stopped", message: refusalMessage("no_location"), retry: true });
        return;
      }
      position = found.position;
    }
    const now = Date.now();
    const prepared = await prepareMark(
      { type, qr, position: position === null ? null : positionOf(position), declaredAt: Math.floor(now / 1000) },
      { store, deviceKeyId: device.deviceKeyId, sign: signOffline, now: () => now },
    );
    await refreshOffline(session.slug);
    if (prepared.kind === "saved") {
      // Kept in the phone, the mark still answers its reminder: the person marked.
      void cancelRemindersFor(type);
      successFeel();
      setPhase({ kind: "saved", line: markLine(type, now, DISPLAY_ZONE) });
    } else if (prepared.kind === "cancelled") {
      flash({ title: "Canceló la verificación.", body: "No se guardó ninguna marca." });
      router.back();
    } else {
      setPhase({ kind: "stopped", message: prepared.kind === "not-ready" ? NOT_READY[prepared.why] : "No se pudo guardar la marca. Intente de nuevo." });
    }
  }

  async function begin() {
    const context = await offlineFor(session.slug).context();
    const needsCode = readQr === null && context !== null && !context.remote && context.qrTypes.includes(type);
    if (needsCode) setPhase({ kind: "scan", problem: null });
    else await save(readQr);
  }

  function scanned(value: string) {
    const reading = qrCodeFrom(value, session.slug);
    if (reading.ok) void save(reading.code);
    else setPhase({ kind: "scan", problem: "Ese no es el código de la pantalla de su centro. Escanee el de su centro." });
  }

  return { phase, begin, scanned, retry: () => {
    setPhase({ kind: "scan", problem: null });
  }, again: () => void save(lastQr.current) };
}

function Saved({ line }: { line: string }) {
  const theme = useTheme();
  return (
    <View style={styles.saved}>
      <Icon name={ICONS.clock} color={theme.primary} size={56} />
      <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>{SAVED_TITLE}</Text>
      <Text style={[styles.line, { color: theme.foreground }]}>{line}</Text>
      <Text style={[styles.body, { color: theme.mutedForeground }]}>{SAVED_BODY}</Text>
      <Text style={[styles.body, { color: theme.mutedForeground }]}>{LOSS_WARNING}</Text>
      <Button title="Listo" onPress={() => {
        router.back();
      }} />
    </View>
  );
}

function Flow({ session, type, qr }: { session: WorkerSession; type: NextMark; qr: string | null }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const flow = useOfflineMark(session, type, qr);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void flow.begin();
  }, [flow]);

  const { phase } = flow;
  if (phase.kind === "scan") {
    return <ScanStep markName={MARK_WORDS[type]} center={null} problem={phase.problem} onScanned={flow.scanned} onRetry={flow.retry} onCancel={() => {
      router.back();
    }} />;
  }
  return (
    <ScrollView
      style={{ backgroundColor: Platform.OS === "android" ? theme.surface : theme.background }}
      contentContainerStyle={[styles.page, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg }]}
    >
      <Text style={[styles.badge, { color: theme.warningForeground, backgroundColor: theme.warning }]}>Sin conexión</Text>
      {phase.kind === "saved" ? <Saved line={phase.line} /> : null}
      {phase.kind === "stopped" ? (
        <View style={styles.saved}>
          <Text style={[styles.body, { color: theme.foreground }]}>{phase.message}</Text>
          {phase.settings === true ? <Button title="Abrir ajustes" icon={ICONS.settings} onPress={() => void Linking.openSettings()} /> : null}
          {phase.retry === true ? <Button title="Intentar otra vez" kind={phase.settings === true ? "plain" : "prominent"} onPress={flow.again} /> : null}
          <Button title="Volver" kind={phase.retry === true ? "plain" : "prominent"} onPress={() => {
            router.back();
          }} />
        </View>
      ) : null}
      {phase.kind === "starting" || phase.kind === "saving" ? <ActivityIndicator color={theme.primary} /> : null}
    </ScrollView>
  );
}

/** Marcar sin conexión: the mark kept in the phone, signed with its key, to be sent on its own (jornada §4). */
export default function OfflineMarkScreen() {
  const { type: typeParam, qr } = useLocalSearchParams<{ type: string; qr?: string }>();
  const session = useSession((state) => state.session);
  const type = TYPES.find((candidate) => candidate === typeParam) ?? null;

  if (session === null || type === null) return null;
  return <Flow session={session} type={type} qr={qr ?? null} />;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: spacing.md, gap: spacing.lg, justifyContent: "center" },
  badge: { alignSelf: "center", fontSize: 14, fontWeight: "600", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, overflow: "hidden" },
  saved: { gap: spacing.md, alignItems: "stretch" },
  title: { fontSize: 26, fontWeight: "600", textAlign: "center" },
  line: { fontSize: 20, fontWeight: "500", textAlign: "center" },
  body: { fontSize: 16, lineHeight: 23, fontWeight: "400", textAlign: "center" },
});
