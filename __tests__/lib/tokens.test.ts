import { colors, MIN_TOUCH_TARGET, radius, resolveColors, spacing } from "../../lib/tokens";

describe("tokens", () => {
  it("exposes the jade primary for light and dark", () => {
    expect(colors.light.primary).toBe("#0B7A6F");
    expect(colors.dark.primary).toBe("#3CCFBD");
  });

  it("exposes the surface and text tokens", () => {
    expect(colors.light).toMatchObject({
      background: "#FBFDFC",
      foreground: "#14211F",
      card: "#FFFFFF",
      mutedForeground: "#56635F",
      border: "#DCE5E2",
    });
    expect(colors.dark).toMatchObject({
      background: "#0F1716",
      foreground: "#F1FAF8",
      card: "#141E1C",
      mutedForeground: "#9DAEAA",
      border: "#26332F",
    });
  });

  it("exposes spacing, radius and touch target scales", () => {
    expect(spacing).toEqual({ xs: 4, sm: 8, md: 16, lg: 24, xl: 32 });
    expect(radius).toEqual({ sm: 6, md: 8, lg: 10, xl: 14 });
    expect(MIN_TOUCH_TARGET).toBe(44);
  });

  it("resolves palette by color scheme, defaulting to light", () => {
    expect(resolveColors("dark")).toBe(colors.dark);
    expect(resolveColors("light")).toBe(colors.light);
    expect(resolveColors(null)).toBe(colors.light);
    expect(resolveColors(undefined)).toBe(colors.light);
  });
});
