import { brandPalette, companyColors, mix } from "../../lib/brand";
import { colors } from "../../lib/tokens";

const ALBA = {
  light: { primary: "#1f4fa3", onPrimary: "#ffffff", soft: "#e8eef8" },
  dark: { primary: "#9db8f0", onPrimary: "#0f1716", soft: "#1b2a45" },
};

// A light brand color: the server gives it dark text (item 10 of the review).
const LIMA = {
  light: { primary: "#c6e84a", onPrimary: "#14211f", soft: "#f4fadf" },
  dark: { primary: "#c6e84a", onPrimary: "#14211f", soft: "#2c3316" },
};

describe("brandPalette", () => {
  it("is Humetría without a company color, with the band in its jade", () => {
    const light = brandPalette("light", null);
    expect(light).toMatchObject({ primary: colors.light.primary, primaryForeground: colors.light.primaryForeground });
    expect(light.band).toBe(colors.light.primary);
    expect(light.onBand).toBe("#FFFFFF");
  });

  it("dresses the light look in the company color, its text and its soft tone", () => {
    expect(brandPalette("light", ALBA)).toMatchObject({
      primary: "#1f4fa3",
      primaryForeground: "#ffffff",
      accent: "#e8eef8",
      secondaryContainer: "#e8eef8",
      onSecondaryContainer: "#1f4fa3",
      band: "#1f4fa3",
      onBand: "#ffffff",
    });
  });

  it("keeps the dark text of a light company color on its buttons and its band", () => {
    expect(brandPalette("light", LIMA)).toMatchObject({ primary: "#c6e84a", primaryForeground: "#14211f", band: "#c6e84a", onBand: "#14211f" });
  });

  it("puts the company's own dark tone on top in the dark look, never a gray band", () => {
    const dark = brandPalette("dark", ALBA);
    expect(dark).toMatchObject({ primary: "#9db8f0", primaryForeground: "#0f1716", accent: "#1b2a45" });
    expect(dark.band).toBe(mix("#1f4fa3", "#000000", 0.45));
    expect(dark.onBand).toBe("#ffffff");
  });

  it("darkens a light company color on top in the dark look, so white reads on it", () => {
    const dark = brandPalette("dark", LIMA);
    expect(dark.band).toBe(mix("#c6e84a", "#000000", 0.7));
    expect(dark.onBand).toBe("#ffffff");
  });

  it("keeps the neutral surfaces of Humetría", () => {
    expect(brandPalette("dark", ALBA)).toMatchObject({ background: colors.dark.background, card: colors.dark.card, danger: colors.dark.danger });
  });
});

describe("mix", () => {
  it("mixes two colors by the share of the second", () => {
    expect(mix("#ffffff", "#000000", 0)).toBe("#ffffff");
    expect(mix("#ffffff", "#000000", 1)).toBe("#000000");
    expect(mix("#ff0000", "#0000ff", 0.5)).toBe("#800080");
  });
});

describe("companyColors", () => {
  it("reads the colors the API sends, and nothing that is not a color", () => {
    expect(companyColors(ALBA)).toEqual(ALBA);
    expect(companyColors(null)).toBeNull();
    expect(companyColors({ light: ALBA.light })).toBeNull();
    expect(companyColors({ ...ALBA, dark: { ...ALBA.dark, primary: "blue" } })).toBeNull();
  });
});
