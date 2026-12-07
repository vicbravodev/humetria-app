import type { AttendanceState } from "../types/worker";

export const ATTENDANCE_LABELS: Record<AttendanceState, string> = {
  not_started: "No ha marcado hoy",
  working: "Jornada en curso",
  on_break: "En descanso",
  finished: "Jornada terminada",
};
