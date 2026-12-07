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
