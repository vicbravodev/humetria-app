import { brandPalette, companyColors, mix } from "../../lib/brand";
import { HUMETRIA, IOS } from "../../lib/palette";
import { toneOf } from "../../lib/tone";

const ALBA = {
  light: { primary: "#1F4FA3", onPrimary: "#FFFFFF", soft: "#E8EEF8" },
  dark: { primary: "#8FB3F0", onPrimary: "#0B1B3A", soft: "#1B2A45" },
  band: { color: "#1F4FA3", onColor: "#FFFFFF" },
};

// A light brand color, as the server sends it: darkened to olive where it is text, picked lime for the band (§1, `band`).
const LIMA = {
  light: { primary: "#677926", onPrimary: "#FFFFFF", soft: "#F4FADF" },
  dark: { primary: "#C6E84A", onPrimary: "#0F1716", soft: "#2C3316" },
  band: { color: "#C6E84A", onColor: "#14211F" },
};

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05);
}

describe("brandPalette on iPhone", () => {
  it("is Humetría's jade without a company color", () => {
    const light = brandPalette("light", null, "ios");
    expect(light).toMatchObject({ acc: HUMETRIA.color, onAcc: HUMETRIA.onColor, band: HUMETRIA.color, onBand: HUMETRIA.onColor });
  });

  it("puts the company's color on the action and the band, around the system's grays", () => {
    expect(brandPalette("light", ALBA, "ios")).toMatchObject({
      page: IOS.light.page,
      card: "#FFFFFF",
      fill: "#E9E9EE",
      acc: "#1F4FA3",
      onAcc: "#FFFFFF",
      soft: "#E8EEF8",
      onSoft: "#1F4FA3",
      band: "#1F4FA3",
      onBand: "#FFFFFF",
      warnBg: "#FFF1CC",
      warn: "#6B4A00",
    });
  });

  it("keeps the old names as the same roles", () => {
    const light = brandPalette("light", ALBA, "ios");
    expect(light).toMatchObject({ primary: light.acc, foreground: light.ink, mutedForeground: light.ink2, background: light.page, warning: light.warnBg });
  });

  it("darkens the band with its own hue in the dark look, white on it, and the server's dark action", () => {
    const dark = brandPalette("dark", ALBA, "ios");
    expect(dark).toMatchObject({ page: "#000000", card: "#1C1C1E", acc: "#8FB3F0", onAcc: "#0B1B3A", soft: "#1B2A45", onBand: "#FFFFFF" });
    expect(Math.round(toneOf(dark.band))).toBe(27);
    expect(contrast(dark.band, "#FFFFFF")).toBeGreaterThan(7);
  });

  it("keeps a light company color as picked on its band, with its dark text", () => {
    expect(brandPalette("light", LIMA, "ios")).toMatchObject({ acc: "#677926", band: "#C6E84A", onBand: "#14211F" });
  });

  it("falls back to the readable color for the band when the API sends no picked one", () => {
    expect(brandPalette("light", { light: LIMA.light, dark: LIMA.dark }, "ios")).toMatchObject({ band: "#677926", onBand: "#FFFFFF" });
  });
});

describe("brandPalette on Android (Material 3 Fidelity)", () => {
  it("keeps the seed on the band and puts the action at tone 40, so a lime still reads", () => {
    const light = brandPalette("light", LIMA, "android");
    expect(light.band).toBe("#C6E84A");
    expect(Math.round(toneOf(light.acc))).toBe(40);
    expect(contrast(light.acc, light.page)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(light.band, light.onBand)).toBeGreaterThanOrEqual(7);
  });

  it("tints the neutrals with the company's hue", () => {
    const light = brandPalette("light", LIMA, "android");
    expect(Math.round(toneOf(light.page))).toBe(98);
    expect(light.page).not.toBe("#FAFAFA");
    expect(contrast(light.ink, light.page)).toBeGreaterThan(12);
  });

  it("turns the band to tone 27 and the action to tone 80 in the dark look", () => {
    const dark = brandPalette("dark", LIMA, "android");
    expect(Math.round(toneOf(dark.band))).toBe(27);
    expect(Math.round(toneOf(dark.acc))).toBe(80);
    expect(contrast(dark.band, dark.onBand)).toBeGreaterThanOrEqual(7);
    expect(contrast(dark.acc, dark.onAcc)).toBeGreaterThanOrEqual(4.5);
  });

  it("puts white on a dark seed's band", () => {
    expect(brandPalette("light", ALBA, "android")).toMatchObject({ band: "#1F4FA3", onBand: "#FFFFFF" });
  });
});

describe("outline", () => {
  // A field's edge must read against the field and whatever sits around it (WCAG 1.4.11, 3:1), on both platforms and
  // in both looks, whatever the company's color: the field is `fill` and sits on the page, the card, the sheet or a filled group.
  const NAVY = {
    light: { primary: "#14284B", onPrimary: "#FFFFFF", soft: "#E6EAF2" },
    dark: { primary: "#A9C1F0", onPrimary: "#0B1B3A", soft: "#1B2A45" },
    band: { color: "#14284B", onColor: "#FFFFFF" },
  };
  const cases = [null, LIMA, NAVY].flatMap((brand) =>
    (["ios", "android"] as const).flatMap((platform) => (["light", "dark"] as const).map((scheme) => ({ brand, platform, scheme }))),
  );

  it.each(cases)("reads at 3:1 on every surface a field touches ($platform, $scheme)", ({ brand, platform, scheme }) => {
    const palette = brandPalette(scheme, brand, platform);
    for (const surface of [palette.fill, palette.card, palette.low, palette.page]) {
      expect(contrast(palette.outline, surface)).toBeGreaterThanOrEqual(3);
    }
  });

  it("is a gray of the system on iPhone", () => {
    expect(brandPalette("light", ALBA, "ios").outline).toBe(IOS.light.outline);
    expect(brandPalette("dark", ALBA, "ios").outline).toBe(IOS.dark.outline);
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
    expect(companyColors(LIMA)).toEqual(LIMA);
    expect(companyColors({ ...LIMA, band: { color: "lime", onColor: "#14211f" } })).toEqual({ light: LIMA.light, dark: LIMA.dark });
    expect(companyColors(null)).toBeNull();
    expect(companyColors({ light: ALBA.light })).toBeNull();
    expect(companyColors({ ...ALBA, dark: { ...ALBA.dark, primary: "blue" } })).toBeNull();
  });
});
