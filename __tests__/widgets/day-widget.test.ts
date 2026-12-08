import { createWidget } from "expo-widgets";

import "../../widgets/day-widget";

jest.mock("expo-widgets", () => ({ createWidget: jest.fn(() => ({ updateSnapshot: jest.fn(), reload: jest.fn() })) }));

describe("DayWidget", () => {
  it("starts with props iOS can keep: no null among them", () => {
    const initial: unknown = jest.mocked(createWidget).mock.calls[0]?.[2];

    expect(initial).toBeDefined();
    expect(Object.values(initial ?? {})).not.toContain(null);
  });
});
