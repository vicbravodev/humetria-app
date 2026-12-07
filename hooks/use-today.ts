import type { AttendanceState, PendingItem } from "../types/worker";

export interface TodaySummary {
  companyName: string;
  attendance: AttendanceState;
  pending: PendingItem[];
}

// TODO: replace with a TanStack Query call to the backend (/me/{slug}/...).
export function useToday(): TodaySummary {
  return {
    companyName: "Constructora Acme",
    attendance: "not_started",
    pending: [
      { id: "p-1", title: "Firmar contrato de trabajo", kind: "document" },
      { id: "p-2", title: "Solicitud de vacaciones por responder", kind: "vacation" },
    ],
  };
}
