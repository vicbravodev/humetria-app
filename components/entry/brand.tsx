import { Image, useColorScheme } from "react-native";

import logoDark from "../../assets/brand/logo-dark.png";
import logoLight from "../../assets/brand/logo.png";
import symbolDark from "../../assets/brand/symbol-dark.png";
import symbolLight from "../../assets/brand/symbol.png";

const LOGO = { light: logoLight, dark: logoDark };
const SYMBOL = { light: symbolLight, dark: symbolDark };

/** Humetría's word mark, in the file of the phone's mode. */
export function Logo({ width = 240 }: { width?: number }) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  return <Image accessibilityLabel="humetría" source={LOGO[scheme]} style={{ width, height: width / 5 }} resizeMode="contain" />;
}

/** The symbol alone, small, at the top of the steps of entering. */
export function BrandSymbol({ size = 30 }: { size?: number }) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  return <Image accessible={false} source={SYMBOL[scheme]} style={{ width: size, height: size }} resizeMode="contain" />;
}
