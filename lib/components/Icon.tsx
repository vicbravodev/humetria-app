import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Platform, useWindowDimensions } from "react-native";

export type IconName = Exclude<SymbolViewProps["name"], string>;

interface IconProps {
  name: IconName;
  color: string;
  size?: number;
}

/**
 * SF Symbols on iOS and Material Symbols on Android: the platform's own icons. On Android the symbol is a letter of a font,
 * which grows with the person's text size inside a box that did not: its box grows with it, or the glyph is cut at the top.
 */
export function Icon({ name, color, size = 20 }: IconProps) {
  const { fontScale } = useWindowDimensions();
  if (Platform.OS !== "android" || fontScale === 1) return <SymbolView name={name} tintColor={color} size={size} />;
  const box = Math.round(size * fontScale * 10) / 10;
  return <SymbolView name={name} tintColor={color} size={size} style={{ width: box, height: box }} />;
}

export const ICONS = {
  chevron: { ios: "chevron.right", android: "chevron_right" },
  back: { ios: "chevron.left", android: "chevron_left" },
  external: { ios: "arrow.up.right.square", android: "open_in_new" },
  person: { ios: "person.text.rectangle", android: "badge" },
  silhouette: { ios: "person.fill", android: "person" },
  calendar: { ios: "calendar", android: "calendar_month" },
  sun: { ios: "sun.max", android: "beach_access" },
  document: { ios: "doc.text", android: "description" },
  enter: { ios: "rectangle.portrait.and.arrow.right", android: "login" },
  clock: { ios: "clock", android: "schedule" },
  cup: { ios: "cup.and.saucer", android: "restaurant" },
  check: { ios: "checkmark.circle", android: "check_circle" },
  done: { ios: "checkmark", android: "check" },
  pin: { ios: "mappin.and.ellipse", android: "location_on" },
  key: { ios: "key", android: "key" },
  qr: { ios: "qrcode.viewfinder", android: "qr_code_scanner" },
  shield: { ios: "checkmark.shield", android: "verified_user" },
  close: { ios: "xmark", android: "close" },
  exit: { ios: "rectangle.portrait.and.arrow.right", android: "logout" },
  flashlight: { ios: "bolt.fill", android: "flash_on" },
  signature: { ios: "signature", android: "draw" },
  camera: { ios: "camera.fill", android: "photo_camera" },
  appearance: { ios: "circle.lefthalf.filled", android: "contrast" },
  bell: { ios: "bell", android: "notifications" },
  share: { ios: "square.and.arrow.up", android: "share" },
  lock: { ios: "lock.fill", android: "lock" },
  faceid: { ios: "faceid", android: "fingerprint" },
  offline: { ios: "wifi.slash", android: "wifi_off" },
  warn: { ios: "exclamationmark.triangle", android: "warning" },
  info: { ios: "info.circle", android: "info" },
  umbrella: { ios: "umbrella", android: "beach_access" },
  more: { ios: "ellipsis", android: "more_horiz" },
  down: { ios: "chevron.down", android: "keyboard_arrow_down" },
  pause: { ios: "pause", android: "pause" },
  cloud: { ios: "icloud.and.arrow.up", android: "cloud_upload" },
  fingerprint: { ios: "touchid", android: "fingerprint" },
  pinCode: { ios: "lock", android: "pin" },
  chip: { ios: "cpu", android: "memory" },
  edit: { ios: "square.and.pencil", android: "edit_note" },
  folder: { ios: "folder", android: "folder" },
  send: { ios: "paperplane", android: "send" },
  settings: { ios: "gear", android: "settings" },
  eye: { ios: "eye", android: "visibility" },
  receipt: { ios: "banknote", android: "receipt_long" },
} as const satisfies Record<string, IconName>;
