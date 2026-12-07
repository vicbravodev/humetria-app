export interface WorkerSession {
  workerId: string;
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
  logoUrl?: string | null;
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

export interface SignInResult {
  session: ApiSession;
  person: Person;
}
