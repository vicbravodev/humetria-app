import type { Company, HomeCompany, HomeData, HomeSection, Logo, NextMark } from "../types/worker";
import { companyColors } from "./brand";
import { ApiError, apiFetch } from "./api";
import type { Day, DayMark, LunchRule, MarkEvidence } from "./day";
import { isRecord } from "./guards";

const NEXT_MARKS: readonly NextMark[] = ["start", "break_start", "break_end", "end"];

function isNextMark(value: unknown): value is NextMark {
  return NEXT_MARKS.some((mark) => mark === value);
}

type RawMark = Omit<DayMark, "evidence"> & { evidence?: unknown };

function isDayMark(value: unknown): value is RawMark {
  return isRecord(value) && isNextMark(value["type"]) && typeof value["time"] === "string" && typeof value["at"] === "string";
}

function evidenceOf(value: unknown): MarkEvidence | null {
  if (!isRecord(value)) return null;
  const { qr, zone, key } = value;
  return typeof qr === "boolean" && typeof zone === "boolean" && typeof key === "boolean" ? { qr, zone, key } : null;
}

function logoOf(value: unknown): Logo | null {
  if (!isRecord(value)) return null;
  const { url, width, height } = value;
  return typeof url === "string" && typeof width === "number" && typeof height === "number" ? { url, width, height } : null;
}

export function companyOf(value: Record<string, unknown>, name: string): HomeCompany {
  const initials = value["initials"];
  return {
    name,
    initials: typeof initials === "string" ? initials : "",
    logo: logoOf(value["logo"]),
    logoDark: logoOf(value["logoDark"]),
    colors: companyColors(value["colors"]),
  };
}

/** The company's look as an invitation or the API brings it: Humetría's where it brings none. */
export function lookOf(company: Company): HomeCompany {
  return isRecord(company) ? companyOf(company, company.name) : { name: company.name, initials: "", logo: null, logoDark: null, colors: null };
}

function isSchedule(value: unknown): value is Day["schedule"] {
  return value === null || (isRecord(value) && (value["start"] === null || typeof value["start"] === "string") && typeof value["minutes"] === "number");
}

type RawDay = Omit<Day, "marks"> & { marks: RawMark[] };

function isDay(value: unknown): value is RawDay {
  return (
    isRecord(value) &&
    (value["center"] === null || typeof value["center"] === "string") &&
    typeof value["timezone"] === "string" &&
    isSchedule(value["schedule"]) &&
    Array.isArray(value["marks"]) &&
    value["marks"].every(isDayMark) &&
    Array.isArray(value["next"]) &&
    value["next"].every(isNextMark)
  );
}

export function isSection(value: unknown): value is HomeSection {
  return (
    isRecord(value) &&
    typeof value["key"] === "string" &&
    typeof value["label"] === "string" &&
    typeof value["description"] === "string"
  );
}

type RawHome = Omit<HomeData, "company" | "day"> & { company: Record<string, unknown> & { name: string }; day: RawDay | null };

function isHomeData(value: unknown): value is RawHome {
  if (!isRecord(value)) return false;
  const { now, company, person, day, sections } = value;
  return (
    typeof now === "string" &&
    isRecord(company) &&
    typeof company["name"] === "string" &&
    isRecord(person) &&
    typeof person["firstName"] === "string" &&
    typeof person["fullName"] === "string" &&
    (day === null || isDay(day)) &&
    Array.isArray(sections) &&
    sections.every(isSection)
  );
}

/** The schedule as the app reads it: the lunch only when it is a number of minutes. */
const LUNCH_RULES: readonly LunchRule[] = ["continuous", "on_site", "discontinuous"];

function scheduleOf(schedule: Day["schedule"]): Day["schedule"] {
  if (schedule === null) return null;
  const lunch: unknown = schedule.lunchMinutes;
  const counted: unknown = schedule.lunchCountedMinutes;
  const rule: unknown = schedule.lunchRule;
  const lunchMinutes = typeof lunch === "number" && lunch >= 0 ? lunch : null;
  // Never more than the lunch itself, and nothing without one.
  const lunchCountedMinutes = lunchMinutes === null || typeof counted !== "number" || counted < 0 ? null : Math.min(counted, lunchMinutes);
  // A rule the app does not know counts nothing: the hours never grow by a guess.
  const lunchRule = LUNCH_RULES.find((known) => known === rule) ?? null;
  return { start: schedule.start, minutes: schedule.minutes, lunchMinutes, lunchCountedMinutes, lunchRule };
}

export async function fetchHome(slug: string, sessionToken: string): Promise<HomeData> {
  const response = await apiFetch(`/companies/${encodeURIComponent(slug)}/home`, { sessionToken }).catch((error: unknown) => {
    // The company of the session is gone (or was never in this server): the session is over, not a page to retry.
    throw error instanceof ApiError && error.status === 404 ? new ApiError("company_gone", 401) : error;
  });
  if (!isHomeData(response)) throw new ApiError("invalid_response", 200);
  const { day } = response;
  return {
    ...response,
    company: companyOf(response.company, response.company.name),
    day: day === null ? null : { ...day, schedule: scheduleOf(day.schedule), marks: day.marks.map((mark) => ({ ...mark, evidence: evidenceOf(mark.evidence) })) },
  };
}
