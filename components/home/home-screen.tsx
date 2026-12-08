import { useEffect } from "react";
import { router } from "expo-router";

import { useHome } from "../../hooks/use-home";
import { usePunch } from "../../hooks/use-punch";
import { useVacations } from "../../hooks/use-vacations";
import { availableDays } from "../../lib/vacation-words";
import type { WorkerSession } from "../../types/worker";
import { syncExitReminder } from "../../lib/exit-reminder";
import { dayGlance, syncGlances } from "../../lib/glance";
import { useSession } from "../../hooks/use-session";
import { FlashBanner } from "../../lib/components/FlashBanner";
import { ICONS, Icon, type IconName } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { ApiError } from "../../lib/api";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { Tile } from "../../lib/components/Tile";
import { dayPlan, greeting, longDate } from "../../lib/day";
import { useTheme } from "../../lib/tokens";
import type { HomeSection } from "../../types/worker";
import { AgreementCard } from "./agreement-card";
import { DayCard } from "./day-card";
import { HomeHeader } from "./home-header";
import { OfflineHome } from "./offline-home";
import { OfflineQueue } from "./offline-queue";

/** The sections Inicio opens in the app, with their screen and icon. */
const OPENS: Partial<Record<string, { route: "/vacations" | "/onboarding"; icon: IconName }>> = {
  vacations: { route: "/vacations", icon: ICONS.sun },
  onboarding: { route: "/onboarding", icon: ICONS.person },
};

/** The days left, said where the canvas says them; the section's own words until they arrive. */
function useVacationWords(session: WorkerSession | null, shown: boolean): string | null {
  const { data } = useVacations(shown ? session : null, 1);
  if (data === undefined) return null;
  const days = availableDays(data);
  return days === 1 ? "Tiene 1 día disponible" : `Tiene ${String(days)} días disponibles`;
}

function Waiting({ sections, session }: { sections: readonly HomeSection[]; session: WorkerSession | null }) {
  const theme = useTheme();
  const vacationWords = useVacationWords(session, sections.some((section) => section.key === "vacations"));
  const shown = sections.flatMap((section) => {
    const opens = OPENS[section.key];
    return opens === undefined ? [] : [{ section, ...opens }];
  });
  if (shown.length === 0) return null;

  return (
    <ListGroup title="Lo que le espera">
      {shown.map(({ section, route, icon }, index) => (
        <ListRow
          key={section.key}
          first={index === 0}
          title={section.label}
          subtitle={section.key === "vacations" ? (vacationWords ?? section.description) : section.description}
          leading={<Tile icon={icon} />}
          trailing={<Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} />}
          onPress={() => {
            router.push(route);
          }}
        />
      ))}
    </ListGroup>
  );
}

/** Inicio is marking: the day, its probable next step, and only what waits for the person. */
export default function HomeScreen() {
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useHome(session);
  // The agreement pending, from the screen of Marcar: only for a company that keeps attendance in the app.
  const punch = usePunch(data?.day === null || data === undefined ? null : session);

  useEffect(() => {
    if (data === undefined) return;
    const now = new Date(data.now);
    void syncExitReminder(data.day, now);
    void syncGlances(dayGlance(data.day, now));
  }, [data]);

  if (data === undefined) {
    if (error instanceof ApiError && error.code === "network_error") return <OfflineHome />;
    return <LoadState error={error} onRetry={() => void refetch()} />;
  }

  const now = new Date(data.now);
  const timezone = data.day?.timezone ?? "America/Mexico_City";
  const place = data.day?.center ?? data.company.name;

  return (
    <Screen
      top={<HomeHeader company={data.company.name} person={data.person.fullName} />}
      title={greeting(data.person.firstName, now, timezone)}
      subtitle={`${longDate(now, timezone)} · ${place}`}
    >
      <FlashBanner />
      {data.day === null ? null : punch.data?.agreement ? <AgreementCard /> : <DayCard plan={dayPlan(data.day, now)} />}
      <OfflineQueue />
      <Waiting sections={data.sections} session={session} />
    </Screen>
  );
}
