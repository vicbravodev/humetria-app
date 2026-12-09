import { brandPalette } from "../../lib/brand";
import { navigationTheme } from "../../lib/navigation-theme";

describe("navigationTheme", () => {
  it("paints what shows between screens with the dark background, so nothing flashes white", () => {
    const palette = brandPalette("dark", null);
    const theme = navigationTheme("dark", palette);

    expect(theme.dark).toBe(true);
    expect(theme.colors.background).toBe(palette.background);
    expect(theme.colors.card).toBe(palette.background);
    expect(theme.colors.text).toBe(palette.foreground);
  });

  it("uses the light background in light mode", () => {
    const palette = brandPalette("light", null);
    const theme = navigationTheme("light", palette);

    expect(theme.dark).toBe(false);
    expect(theme.colors.background).toBe(palette.background);
    expect(theme.colors.primary).toBe(palette.primary);
  });
});
