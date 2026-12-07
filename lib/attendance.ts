import type { AttendanceState, MarkType } from "../types/worker";

export const MARK_LABELS: Record<MarkType, string> = {
  entry: "Marcar entrada",
  break_start: "Iniciar descanso",
  break_end: "Terminar descanso",
  exit: "Marcar salida",
};

export const MARK_ORDER: readonly MarkType[] = [
  "entry",
  "break_start",
  "break_end",
  "exit",
];

export const ALLOWED_MARKS: Record<AttendanceState, readonly MarkType[]> = {
  not_started: ["entry"],
  working: ["break_start", "exit"],
  on_break: ["break_end"],
  finished: [],
};

export const ATTENDANCE_LABELS: Record<AttendanceState, string> = {
  not_started: "No ha marcado hoy",
  working: "Jornada en curso",
  on_break: "En descanso",
  finished: "Jornada terminada",
};
