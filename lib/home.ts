import type { AttendanceState, HomeData, HomeSection, NextMark } from "../types/worker";
import { ApiError, apiFetch } from "./api";
import { isRecord } from "./guards";

const NEXT_MARKS: readonly NextMark[] = ["start", "break_start", "break_end", "end"];

function isNextMark(value: unknown): value is NextMark {
  return NEXT_MARKS.some((mark) => mark === value);
}

function isDay(value: unknown): value is NonNullable<HomeData["day"]> {
  return (
    isRecord(value) &&
    Array.isArray(value["marks"]) &&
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
  const { company, person, day, sections } = value;
  return (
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

/** `next` is the server's sequence; null means there is nothing to mark today. */
export function attendanceState({
  marks,
  next,
}: NonNullable<HomeData["day"]>): AttendanceState | null {
  if (next.includes("start")) return "not_started";
  if (next.includes("break_end")) return "on_break";
  if (next.length > 0) return "working";
  return marks.length > 0 ? "finished" : null;
}
