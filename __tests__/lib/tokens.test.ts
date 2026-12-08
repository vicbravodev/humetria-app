import { colors, fonts, MIN_TOUCH_TARGET, radius, resolveColors, spacing } from "../../lib/tokens";

describe("tokens", () => {
  it("exposes the jade primary for light and dark", () => {
    expect(colors.light.primary).toBe("#0B7A6F");
    expect(colors.dark.primary).toBe("#3CCFBD");
  });

  it("uses the surfaces of the approved native canvas: a grouped background with white cards", () => {
    expect(colors.light).toMatchObject({
      background: "#F2F6F5",
      foreground: "#14211F",
      card: "#FFFFFF",
      mutedForeground: "#56635F",
      border: "#DCE5E2",
      separator: "#E3EAE7",
      accent: "#E5F1EE",
    });
    expect(colors.dark).toMatchObject({
      background: "#0B1211",
      foreground: "#F1FAF8",
      card: "#162120",
      mutedForeground: "#9DAEAA",
      border: "#26332F",
      separator: "#24312E",
      accent: "#213330",
    });
  });

  it("names the warning and the refusal with their own text color", () => {
    expect(colors.light).toMatchObject({ warning: "#F6EEDC", warningForeground: "#7A5714", danger: "#B3261E", dangerBackground: "#FBE7E4" });
    expect(colors.dark).toMatchObject({ warning: "#33291A", warningForeground: "#E9C886", danger: "#FF8A7A", dangerBackground: "#3A2220" });
  });

  it("gives Android its Material 3 containers", () => {
    expect(colors.light).toMatchObject({ surface: "#F5FAF8", container: "#E9F0EE", containerHigh: "#DFE8E5", secondaryContainer: "#CFE8E2", onSecondaryContainer: "#05201C" });
    expect(colors.dark).toMatchObject({ surface: "#0F1716", container: "#18221F", containerHigh: "#22302C", secondaryContainer: "#1F4A43", onSecondaryContainer: "#B8F5EC" });
  });

  it("names Figtree by the PostScript name of each embedded file, up to semibold", () => {
    expect(fonts).toEqual({ regular: "Figtree-Regular", medium: "Figtree-Medium", semibold: "Figtree-SemiBold" });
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
