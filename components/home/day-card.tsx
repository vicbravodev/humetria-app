import { authenticateAsync } from "expo-local-authentication";
import { router } from "expo-router";
import { Platform, StyleSheet, Text, View } from "react-native";

import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { ICONS, type IconName } from "../../lib/components/Icon";
import { Tile } from "../../lib/components/Tile";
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

  if (!visible) return <Button title="Ver mis horas" kind="plain" onPress={() => void reveal()} />;

  const worked = durationLabel(plan.worked);
  const of = plan.state === "finished" ? "trabajadas" : plan.planned === null ? "hoy" : `de ${durationLabel(plan.planned)}`;
  return (
    <View style={styles.hours}>
      <HoursArc share={plan.planned === null ? 0 : plan.worked / plan.planned} label={`${worked} ${of}`} />
      <Text style={[styles.worked, { color: theme.foreground }]}>{worked}</Text>
      <Text style={[styles.of, { color: theme.mutedForeground }]}>{of}</Text>
    </View>
  );
}

export function DayCard({ plan }: { plan: DayPlan }) {
  const theme = useTheme();
  const android = Platform.OS === "android";

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderRadius: android ? 24 : 30 }]}>
      <View style={styles.status}>
        <Tile icon={STATE_ICONS[plan.state]} large />
        <View style={styles.text}>
          <Text style={[styles.title, { color: theme.foreground }]}>{plan.title}</Text>
          {plan.detail !== null ? <Text style={[styles.detail, { color: theme.mutedForeground }]}>{plan.detail}</Text> : null}
        </View>
        {plan.state !== "not_started" && plan.state !== "none" ? <Hours plan={plan} /> : null}
      </View>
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
  status: { flexDirection: "row", alignItems: "center", gap: 14 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 19, fontFamily: fonts.semibold },
  detail: { fontSize: 15, fontFamily: fonts.regular },
  hours: { alignItems: "center" },
  worked: { fontSize: 15, fontFamily: fonts.semibold, marginTop: 2 },
  of: { fontSize: 13, fontFamily: fonts.regular },
});
