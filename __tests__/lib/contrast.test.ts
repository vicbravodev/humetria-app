import { contrast, readableOn } from "../../lib/contrast";

describe("contrast (WCAG 2)", () => {
  it("measures black on white as 21 and a color on itself as 1", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrast("#1F4FA3", "#1F4FA3")).toBeCloseTo(1, 5);
  });
});

describe("readableOn (round 5: the action's blue gave 4.22:1 on the dark dialog)", () => {
  it("keeps a color that already reads", () => {
    expect(readableOn("#0B7A6F", "#FFFFFF")).toBe("#0B7A6F");
  });

  it("lightens it on a dark surface just until it reaches 4.5:1", () => {
    const out = readableOn("#5B86D6", "#2C2C2E");
    expect(contrast(out, "#2C2C2E")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(out, "#2C2C2E")).toBeLessThan(5);
  });

  it("darkens it on a light surface", () => {
    const out = readableOn("#C6E84A", "#FFFFFF");
    expect(contrast(out, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  });
});
