import type { HomeData, HomeSection, NextMark } from "../types/worker";
import { ApiError, apiFetch } from "./api";
import type { Day, DayMark } from "./day";
import { isRecord } from "./guards";

const NEXT_MARKS: readonly NextMark[] = ["start", "break_start", "break_end", "end"];

function isNextMark(value: unknown): value is NextMark {
  return NEXT_MARKS.some((mark) => mark === value);
}

function isDayMark(value: unknown): value is DayMark {
  return isRecord(value) && isNextMark(value["type"]) && typeof value["time"] === "string" && typeof value["at"] === "string";
}

function isSchedule(value: unknown): value is Day["schedule"] {
  return value === null || (isRecord(value) && (value["start"] === null || typeof value["start"] === "string") && typeof value["minutes"] === "number");
}

function isDay(value: unknown): value is Day {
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

function isSection(value: unknown): value is HomeSection {
  return (
    isRecord(value) &&
    typeof value["key"] === "string" &&
    typeof value["label"] === "string" &&
    typeof value["description"] === "string"
  );
}

function isHomeData(value: unknown): value is HomeData {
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

export async function fetchHome(slug: string, sessionToken: string): Promise<HomeData> {
  const response = await apiFetch(`/companies/${encodeURIComponent(slug)}/home`, { sessionToken });
  if (!isHomeData(response)) throw new ApiError("invalid_response", 200);
  return response;
}
