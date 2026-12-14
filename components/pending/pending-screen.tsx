import { router } from "expo-router";
import { Linking, Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { useHome } from "../../hooks/use-home";
import { useSession } from "../../hooks/use-session";
import { useWeek } from "../../hooks/use-week";
import { localDate } from "../../lib/day";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { LoadState } from "../../lib/components/LoadState";
import { Enter } from "../../lib/components/Motion";
import { Screen } from "../../lib/components/Screen";
import { pendingItems } from "../../lib/pending";
import {
  pendingTasks,
  type PendingTask,
  type TaskIcon,
  type WeekTotals,
} from "../../lib/pending-tasks";
import type { Week } from "../../lib/week";
import { weekPlanned } from "../../lib/week-bars";
import { radius, spacing, useTheme } from "../../lib/tokens";
import { useHoursVisible } from "../home/day-band";

const ANDROID = Platform.OS === "android";

const ICON: Record<TaskIcon, (typeof ICONS)[keyof typeof ICONS]> = {
  clock: ICONS.clock,
  calendar: ICONS.calendar,
  folder: ICONS.folder,
  umbrella: ICONS.umbrella,
  receipt: ICONS.receipt,
  external: ICONS.external,
};

function open(task: PendingTask) {
  switch (task.opens.in) {
    case "web":
      void Linking.openURL(task.opens.url);
      return;
    case "mark":
      router.push({ pathname: "/mark", params: { type: task.opens.type } });
      return;
    case "app":
      router.push(task.opens.route);
  }
}

/** One thing that waits: a tile with its sign, when or where, what, a line of detail and its own button. */
function TaskCard({ task }: { task: PendingTask }) {
  const theme = useTheme();
  const warn = task.tone === "warn";
  const web = task.opens.in === "web";
  return (
    <View style={[styles.card, { backgroundColor: theme.card }]}>
      <View style={styles.cardTop}>
        <View
          style={[
            styles.tile,
            { backgroundColor: warn ? theme.warnBg : theme.soft },
          ]}
        >
          <Icon
            name={ICON[task.icon]}
            color={warn ? theme.warn : theme.onSoft}
            size={22}
          />
        </View>
        <View style={styles.words}>
          <Text
            style={[styles.kicker, { color: warn ? theme.warn : theme.ink2 }]}
          >
            {task.kicker}
          </Text>
          <Text style={[styles.head, { color: theme.ink }]}>{task.head}</Text>
          <Text style={[styles.body, { color: theme.ink2 }]}>{task.body}</Text>
        </View>
      </View>
      <Button
        accessibilityLabel={`${task.action}: ${task.head}${web ? ", se abre en el navegador" : ""}`}
        title={task.action}
        kind={task.primary ? "prominent" : "secondary"}
        small
        onPress={() => {
          open(task);
        }}
      />
    </View>
  );
}

/** Humetría's h: nothing waits, the mark rests. */
function Rest({ color }: { color: string }) {
  return (
    <Svg width={40} height={40} viewBox="0 0 64 64">
      <Path
        d="M14 6v52M14 38c0-18 36-18 36 0v20"
        fill="none"
        stroke={color}
        strokeWidth={9}
        strokeLinecap="round"
      />
      <Circle cx={32} cy={50} r={6} fill={color} />
    </Svg>
  );
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** What last week worked and agreed, while it waits to be confirmed. */
function waitingTotals(week: Week | undefined): WeekTotals | null {
  if (week?.status !== "pending") return null;
  return { worked: week.days.reduce((total, day) => total + day.workedMinutes, 0), scheduled: weekPlanned(week.days) };
}

export default function PendingScreen() {
  const theme = useTheme();
  const session = useSession((state) => state.session);
  const hours = useHoursVisible();
  const { data, error, refetch } = useHome(session);
  // Last week's hours go on its card only when it is the one week that waits and the hours may show.
  const oneWeek = data !== undefined && hours && pendingItems(data.sections).some((item) => item.key === "attendance" && item.pending === 1);
  const lastWeek = data === undefined ? null : localDate(new Date(Date.parse(data.now) - WEEK_MS), data.day?.timezone ?? "America/Mexico_City");
  const week = useWeek(oneWeek ? session : null, lastWeek);

  if (data === undefined)
    return <LoadState error={error} onRetry={() => void refetch()} />;

  const tasks = pendingTasks(
    pendingItems(data.sections),
    data.day,
    new Date(data.now),
    hours,
    oneWeek ? waitingTotals(week.data) : null,
  );

  if (tasks.length === 0) {
    return (
      <Screen title="Pendientes" onRefresh={refetch}>
        <View style={styles.empty}>
          <View style={[styles.restCircle, { backgroundColor: theme.soft }]}>
            <Rest color={theme.onSoft} />
          </View>
          <Text
            accessibilityRole="header"
            style={[styles.emptyTitle, { color: theme.ink }]}
          >
            Todo al día
          </Text>
          <Text style={[styles.emptyText, { color: theme.ink2 }]}>
            Aquí aparece lo que espera su respuesta: marcar, confirmar su semana
            o completar su expediente.
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      title="Pendientes"
      subtitle="Lo que espera su respuesta."
      onRefresh={refetch}
    >
      <View style={styles.list}>
        {tasks.map((task, index) => (
          <Enter key={task.key} index={index}>
            <TaskCard task={task} />
          </Enter>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  card: { padding: 16, borderRadius: ANDROID ? 20 : radius.card, gap: 12 },
  cardTop: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  tile: {
    width: 42,
    height: 42,
    borderRadius: ANDROID ? 21 : 12,
    alignItems: "center",
    justifyContent: "center",
  },
  words: { flex: 1 },
  kicker: { fontSize: 13, lineHeight: 17, fontWeight: "500" },
  head: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  body: {
    marginTop: 2,
    fontSize: 14,
    lineHeight: 19,
  },
  empty: {
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: spacing.xl * 3,
    paddingBottom: 160,
  },
  restCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: ANDROID ? "400" : "700",
    textAlign: "center",
  },
  emptyText: {
    fontSize: 15,
    lineHeight: 20,
    textAlign: "center",
  },
});
