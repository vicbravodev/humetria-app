import type { CompanyColors } from "../lib/brand";
import type { Day } from "../lib/day";

export interface WorkerSession {
  slug: string;
  name: string;
  token: string;
}

export type MarkType = "entry" | "exit" | "break_start" | "break_end";

export interface Company {
  slug: string;
  name: string;
  /** The company's logo with its size, or null: then the app looks like Humetría (contract §1, `company`). */
  logo?: { url: string; width: number; height: number } | null;
  /** The rest of its look, as the server sends it: read with `lookOf`, which checks it. */
  initials?: string;
  logoDark?: unknown;
  colors?: unknown;
}

export interface Person {
  firstName: string;
  fullName: string;
}

export interface ApiSession {
  token: string;
  idleMinutes: number;
  expiresAt: string;
}

export interface InvitationPreview {
  company: Company;
  /** Only the first name, to greet: a guessed code must not reveal the whole name. */
  person: { firstName: string };
  /** The person's center, or null without one in use. */
  center: string | null;
  challenge: string;
  challengeExpiresAt: string;
}

export interface Registration {
  company: Company;
  person: Person;
  deviceKeyId: string;
  session: ApiSession;
}

export type NextMark = "start" | "break_start" | "break_end" | "end";

export interface HomeSection {
  key: string;
  label: string;
  description: string;
  pending?: unknown;
  externalUrl?: unknown;
  /** What a section brings of its own: `expenses` brings what waits of Gastos (docs/api/gastos.md §1.1). */
  detail?: unknown;
}

export interface Logo {
  url: string;
  width: number;
  height: number;
}

/** The company as Hoy dresses itself in it; null where the company set nothing (then the app looks like Humetría). */
export interface HomeCompany {
  name: string;
  initials: string;
  logo: Logo | null;
  logoDark: Logo | null;
  colors: CompanyColors | null;
}

// Only the fields the app reads from GET /companies/{slug}/home.
export interface HomeData {
  /** The server's clock when it answered: the app counts hours from it, never from the phone's. */
  now: string;
  company: HomeCompany;
  person: Person;
  day: Day | null;
  sections: HomeSection[];
}

export interface SignInResult {
  session: ApiSession;
  person: Person;
}
