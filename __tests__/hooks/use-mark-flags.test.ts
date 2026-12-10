import AsyncStorage from "@react-native-async-storage/async-storage";

import { flagReason, todayFlags, useMarkFlags } from "../../hooks/use-mark-flags";

describe("useMarkFlags", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useMarkFlags.setState({ date: null, flags: {} });
  });

  it("keeps the flag of a mark taken today, and forgets yesterday's when a new day's comes", () => {
    useMarkFlags.getState().remember("2026-12-08", "start", "09:01", { reason: "outside_zone", meters: 40 });
    useMarkFlags.getState().remember("2026-12-09", "break_end", "15:01", { reason: "outside_zone", meters: 917 });

    expect(useMarkFlags.getState().flags).toEqual({ "break_end@15:01": { reason: "outside_zone", meters: 917 } });
  });

  it("comes back after the app closes", async () => {
    useMarkFlags.getState().remember("2026-12-09", "end", "18:24", { reason: "no_location", meters: null });
    useMarkFlags.setState({ date: null, flags: {} });

    await useMarkFlags.getState().restore();

    expect(todayFlags(useMarkFlags.getState(), "2026-12-09")).toEqual({ "end@18:24": { reason: "no_location", meters: null } });
    expect(todayFlags(useMarkFlags.getState(), "2026-12-10")).toEqual({});
  });
});

describe("restore", () => {
  it("keeps a mark flagged meanwhile over the older memory", async () => {
    useMarkFlags.getState().remember("2026-12-09", "end", "18:24", { reason: "no_location", meters: null });
    useMarkFlags.setState({ date: "2026-12-10", flags: { "start@9:00": { reason: "outside_zone", meters: 30 } } });

    await useMarkFlags.getState().restore();

    expect(useMarkFlags.getState().date).toBe("2026-12-10");
  });
});

describe("flagReason", () => {
  it("keeps only what RH will see flagged", () => {
    expect(flagReason("outside_zone")).toBe("outside_zone");
    expect(flagReason("away_center")).toBe("away_center");
    expect(flagReason("visit")).toBeNull();
    expect(flagReason(null)).toBeNull();
  });
});
