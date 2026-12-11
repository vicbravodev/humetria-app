import { ApiError, apiFetch } from "./api";
import { isRecord } from "./guards";

/*
 * The next days of the person, today first, at the clock of their center (contract docs/api/jornada.md §6 of the API): what
 * the phone needs to remind them to mark, with the instants each day starts and ends already reckoned by the server.
 */

export type DayOff = "holiday" | "vacation" | "leave";

export interface UpcomingDay {
  date: string;
  off: DayOff | null;
  /** Null on a rest day, a day off or without a schedule. The instants are null without a start time. */
  schedule: { startsAt: string | null; endsAt: string | null } | null;
}

const OFF: readonly DayOff[] = ["holiday", "vacation", "leave"];

function instant(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && !Number.isNaN(Date.parse(value)));
}

function dayOf(value: unknown): UpcomingDay | null {
  if (!isRecord(value) || typeof value["date"] !== "string") return null;
  const off = OFF.find((known) => known === value["off"]) ?? null;
  const schedule = value["schedule"];
  if (schedule === null) return { date: value["date"], off, schedule: null };
  if (!isRecord(schedule) || !instant(schedule["startsAt"]) || !instant(schedule["endsAt"])) return null;
  return { date: value["date"], off, schedule: { startsAt: schedule["startsAt"], endsAt: schedule["endsAt"] } };
}

/** The days as the server sent them; an answer the app cannot read is an error, never days without reminders. */
export async function fetchUpcoming(slug: string, sessionToken: string): Promise<UpcomingDay[]> {
  const response = await apiFetch(`/companies/${encodeURIComponent(slug)}/schedule`, { sessionToken });
  const days = isRecord(response) && Array.isArray(response["days"]) ? response["days"].map(dayOf) : null;
  if (days === null || days.some((day) => day === null)) throw new ApiError("invalid_response", 200);
  return days.filter((day): day is UpcomingDay => day !== null);
}
