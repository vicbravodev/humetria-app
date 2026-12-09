import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

import { type DayFlags, flagKey, type FlagReason, type MarkFlag } from "../lib/day-card";
import { isRecord } from "../lib/guards";
import type { NextMark } from "../types/worker";

const KEY = "mark_flags";

const REASONS: readonly FlagReason[] = ["outside_zone", "away_center", "no_location"];

/** The server's flag of a mark, as the app keeps it; any other flag (a visit, field work) is not flagged for RH. */
export function flagReason(flag: string | null): FlagReason | null {
  return REASONS.find((reason) => reason === flag) ?? null;
}

interface FlagsState {
  /** The local date the flags belong to: they only describe today's card. */
  date: string | null;
  flags: DayFlags;
  remember: (date: string, type: NextMark, time: string, flag: MarkFlag) => void;
  restore: () => Promise<void>;
}

function isFlag(value: unknown): value is MarkFlag {
  return isRecord(value) && typeof value["reason"] === "string" && REASONS.some((reason) => reason === value["reason"]) && (value["meters"] === null || typeof value["meters"] === "number");
}

/**
 * The marks of today that the server flagged when this phone took them (outside the zone, away from the center, without
 * location). Hoy's API does not repeat it; the answer to each mark does, so the phone keeps it for its card.
 */
export const useMarkFlags = create<FlagsState>((set, get) => ({
  date: null,
  flags: {},
  remember: (date, type, time, flag) => {
    const kept = get().date === date ? get().flags : {};
    const flags = { ...kept, [flagKey(type, time)]: flag };
    set({ date, flags });
    void AsyncStorage.setItem(KEY, JSON.stringify({ date, flags })).catch(() => undefined);
  },
  restore: async () => {
    const raw = await AsyncStorage.getItem(KEY).catch(() => null);
    if (raw === null) return;
    try {
      const value: unknown = JSON.parse(raw);
      if (!isRecord(value) || typeof value["date"] !== "string" || !isRecord(value["flags"])) return;
      const flags: Record<string, MarkFlag> = {};
      for (const [key, flag] of Object.entries(value["flags"])) if (isFlag(flag)) flags[key] = flag;
      // A mark taken meanwhile is newer than the memory: it stays.
      if (get().date === null) set({ date: value["date"], flags });
    } catch {
      // A broken memory only loses the amber of today's card.
    }
  },
}));

/** Today's flags, or none when the memory is of another day. */
export function todayFlags(state: { date: string | null; flags: DayFlags }, today: string): DayFlags {
  return state.date === today ? state.flags : {};
}
