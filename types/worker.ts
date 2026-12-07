export interface WorkerSession {
  slug: string;
  name: string;
  token: string;
}

export type MarkType = "entry" | "exit" | "break_start" | "break_end";

export type AttendanceState =
  | "not_started"
  | "working"
  | "on_break"
  | "finished";

export interface PendingItem {
  id: string;
  title: string;
  kind: "document" | "vacation" | "other";
}

export interface Company {
  slug: string;
  name: string;
  /** The company's logo with its size, or null: then the app looks like Humetría (contract §1, `company`). */
  logo?: { url: string; width: number; height: number } | null;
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
}

// Only the fields the app reads from GET /companies/{slug}/home.
export interface HomeData {
  company: { name: string };
  person: { firstName: string };
  day: { marks: unknown[]; next: NextMark[] } | null;
  sections: HomeSection[];
}

export interface SignInResult {
  session: ApiSession;
  person: Person;
}
