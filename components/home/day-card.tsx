import { authenticateAsync } from "expo-local-authentication";
import { router } from "expo-router";
import { Platform, StyleSheet, Text, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS, type IconName } from "../../lib/components/Icon";
import { type DayPlan, type DayState, durationLabel } from "../../lib/day";
import { fonts, useTheme } from "../../lib/tokens";
import type { NextMark } from "../../types/worker";
import { HoursArc } from "./hours-arc";

/** The hours show for this long after the person confirmed it is them: anyone may be holding the phone later. */
export const HOURS_VISIBLE_MS = 30 * 60_000;

const STATE_ICONS: Record<DayState, IconName> = {
  not_started: ICONS.enter,
  working: ICONS.clock,
  on_break: ICONS.cup,
  finished: ICONS.check,
  none: ICONS.calendar,
};

function mark(type: NextMark) {
  router.push({ pathname: "/mark", params: { type } });
}

function Hours({ plan }: { plan: DayPlan }) {
  const theme = useTheme();
  const verifiedAt = useSession((state) => state.verifiedAt);
  const markVerified = useSession((state) => state.markVerified);
  const visible = verifiedAt !== null && Date.now() - verifiedAt < HOURS_VISIBLE_MS;

  async function reveal() {
    const result = await authenticateAsync({ promptMessage: "Confirme que es usted para ver sus horas" });
    if (result.success) markVerified();
  }

  if (!visible) {
    return (
      <HoursArc share={0} label="Sus horas, ocultas">
        <Button title="Ver mis horas" kind="plain" onPress={() => void reveal()} />
      </HoursArc>
    );
  }

  const worked = durationLabel(plan.worked);
  const of = plan.state === "finished" ? "trabajadas" : plan.planned === null ? "hoy" : `de ${durationLabel(plan.planned)}`;
  return (
    <HoursArc share={plan.planned === null ? 0 : plan.worked / plan.planned} label={`${worked} ${of}`}>
      <Text style={[styles.worked, { color: theme.foreground }]}>{worked}</Text>
      <Text style={[styles.of, { color: theme.mutedForeground }]}>{of}</Text>
    </HoursArc>
  );
}

/** The state of the day as the canvas says it: a pill in the accent, a dot while working, its symbol otherwise. */
function StatePill({ plan }: { plan: DayPlan }) {
  const theme = useTheme();
  return (
    <View style={styles.status}>
      <View style={[styles.pill, { backgroundColor: theme.accent }]}>
        {plan.state === "working" ? (
          <View style={[styles.halo, { backgroundColor: `${theme.primary}33` }]}>
            <View style={[styles.dot, { backgroundColor: theme.primary }]} />
          </View>
        ) : (
          <Icon name={STATE_ICONS[plan.state]} color={theme.primary} size={16} />
        )}
        <Text style={[styles.title, { color: theme.primary }]}>{plan.title}</Text>
      </View>
      {plan.detail !== null ? <Text style={[styles.detail, { color: theme.mutedForeground }]}>{plan.detail}</Text> : null}
    </View>
  );
}

export function DayCard({ plan }: { plan: DayPlan }) {
  const theme = useTheme();
  const android = Platform.OS === "android";

  return (
    <View style={[styles.card, { backgroundColor: android ? theme.container : theme.card, borderRadius: android ? 24 : 26 }]}>
      <StatePill plan={plan} />
      {plan.state !== "not_started" && plan.state !== "none" ? <Hours plan={plan} /> : null}
      {plan.primary !== null ? (
        <Button title={plan.primary.label} onPress={() => {
          if (plan.primary !== null) mark(plan.primary.type);
        }} />
      ) : null}
      {plan.secondary !== null ? (
        <Button
          title={plan.secondary.label}
          kind={plan.state === "finished" ? "secondary" : "plain"}
          onPress={() => {
            if (plan.secondary !== null) mark(plan.secondary.type);
          }}
        />
      ) : null}
      {plan.state === "finished" ? (
        <Button title="Ver mi semana" kind="plain" onPress={() => {
          router.push("/week");
        }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 12 },
  status: { alignItems: "center", gap: 4 },
  pill: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32, paddingHorizontal: 14, borderRadius: 999 },
  halo: { width: 16, height: 16, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  dot: { width: 8, height: 8, borderRadius: 999 },
  title: { fontSize: 15, fontFamily: fonts.semibold },
  detail: { fontSize: 15, fontFamily: fonts.regular, textAlign: "center" },
  worked: { fontSize: 26, lineHeight: 30, fontFamily: fonts.semibold, fontVariant: ["tabular-nums"] },
  of: { fontSize: 13, fontFamily: fonts.regular },
});
