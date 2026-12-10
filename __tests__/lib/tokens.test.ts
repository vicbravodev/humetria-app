import { figures, fonts, MIN_TOUCH_TARGET, radius, spacing, type } from "../../lib/tokens";

describe("tokens", () => {
  it("names Figtree by the PostScript name of each embedded file, up to extrabold for the stamp", () => {
    expect(fonts).toEqual({
      regular: "Figtree-Regular",
      medium: "Figtree-Medium",
      semibold: "Figtree-SemiBold",
      bold: "Figtree-Bold",
      extrabold: "Figtree-ExtraBold",
    });
  });

  it("keeps Humetría's letter for the figures, always tabular", () => {
    expect(figures.clock).toMatchObject({ fontFamily: "Figtree-Bold", fontSize: 64, fontVariant: ["tabular-nums"] });
    expect(figures.stamp).toMatchObject({ fontFamily: "Figtree-ExtraBold", fontSize: 54 });
    expect(figures.cell).toMatchObject({ fontFamily: "Figtree-Bold", fontSize: 22 });
  });

  it("writes everything else in the system's letter, on iPhone's Dynamic Type scale", () => {
    expect(type.largeTitle).toEqual({ fontSize: 34, lineHeight: 41, fontWeight: "700" });
    expect(type.body).toEqual({ fontSize: 17, lineHeight: 22, fontWeight: "400" });
    expect(Object.values(type).some((style) => "fontFamily" in style)).toBe(false);
  });

  it("rounds as iPhone does: cells 14, cards 24, groups 26, sheets 44", () => {
    expect(radius).toMatchObject({ cell: 14, card: 24, group: 26, sheet: 44, dialog: 34, note: 16 });
  });

  it("spaces on 4 and keeps a 44 pt touch target", () => {
    expect(spacing).toEqual({ xs: 4, sm: 8, md: 16, lg: 24, xl: 32 });
    expect(MIN_TOUCH_TARGET).toBe(44);
  });
});
