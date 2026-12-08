// Images bundled by Metro: an import is the source an <Image> takes.
declare module "*.png" {
  import type { ImageSourcePropType } from "react-native";
  const source: ImageSourcePropType;
  export default source;
}
