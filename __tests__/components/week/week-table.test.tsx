import { fireEvent, render, screen } from "@testing-library/react-native";
import * as ReactNative from "react-native";

import { WeekTable } from "../../../components/week/week-table";
import type { Week, WeekDay, WeekMark } from "../../../lib/week";
import { weekRows } from "../../../lib/week-table";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

function mark(type: WeekMark["type"], time: string): WeekMark {
  return { id: `${type}-${time}`, type, time, clock: null, nextDay: false, corrected: false, offline: false, review: null, reviewNote: null };
}

const DAY: WeekDay = {
  date: "2026-11-30", marks: [mark("start", "09:00"), mark("break_start", "14:00"), mark("break_end", "15:00"), mark("end", "18:02")],
  workedMinutes: 482, scheduledMinutes: 480, restDay: false, missingEnd: false, absence: null, required: true, uncovered: false,
};

const WEEK: Week = {
  week: { start: "2026-11-30", end: "2026-12-06" }, status: "open", answeredAt: null, disputeReason: null, resolution: null, digest: "d",
  blocked: null, days: [DAY], requests: [], summary: { ordinaryMinutes: 480, overtimeMinutes: 2 }, mayConfirm: false, mayDispute: false,
  previous: "2026-11-23", next: null,
};

describe("WeekTable with large text (round 4)", () => {
  it("gives headings, hours, day and total one same size that fits, instead of shrinking each to its cell", async () => {
    jest.spyOn(ReactNative, "useWindowDimensions").mockReturnValue({ width: 393, height: 852, scale: 3, fontScale: 1.3 });
    await render(<WeekTable week={WEEK} rows={weekRows(WEEK, { date: "2026-12-07", minutes: 600 })} />);

    await fireEvent(screen.getByTestId("week-table"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 361, height: 300 } } });
    for (const label of ["Entrada", "Comida", "Regreso", "Salida", "00:00"]) {
      await fireEvent(screen.getByTestId(`table-measure-${label}`, { includeHiddenElements: true }), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: label === "00:00" ? 40 : 48, height: 16 } } });
    }

    const heads = ["Entrada", "Regreso"].map((text) => screen.getAllByText(text, { includeHiddenElements: true }).find((found) => found.props.allowFontScaling !== false));
    const sizes = [...heads.filter((found) => found !== undefined), ...["9:00", "18:02", "lun 30", "8:02"].map((text) => screen.getByText(text))];
    expect(sizes).toHaveLength(6);
    const limits = new Set(sizes.map((text): unknown => text.props.maxFontSizeMultiplier));
    expect(limits.size).toBe(1);
    const [limit] = [...limits];
    expect(typeof limit === "number" ? limit : 0).toBeCloseTo(1.02, 2);
    for (const text of sizes) expect(text.props.adjustsFontSizeToFit).toBe(false);
  });
});
