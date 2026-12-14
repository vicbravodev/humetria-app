import { Button as SwiftButton, Host, Image, Menu } from "@expo/ui/swift-ui";
import { buttonBorderShape, buttonStyle, controlSize, menuIndicator } from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, withSpring } from "react-native-reanimated";

import { tapFeel } from "../feel";
import { SPRING } from "../motion";
import { type, useTheme } from "../tokens";
import { Icon, type IconName } from "./Icon";
import { usePressScale } from "./Motion";

export interface MenuItem {
  label: string;
  /** SF Symbol and Material Symbol of the item. */
  icon: IconName;
  onPress: () => void;
}

interface ThumbButtonProps {
  label: string;
  /** Under the label, smaller: «Lleva 3 h 12 min». iPhone only, as the canvas draws it. */
  sub?: string | null;
  onPress: () => void;
  /** The other steps: «…» on iPhone (the system's menu), the right half of Material's split button on Android. */
  menu?: readonly MenuItem[];
  /** What the screen reader calls «…» (or Android's arrow): what the menu holds. */
  moreLabel?: string;
}

const ANDROID = Platform.OS === "android";

/** iPhone's «…»: a glass circle that opens the system's context menu. */
function IosMore({ items, label }: { items: readonly MenuItem[]; label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.more} accessibilityLabel={label}>
      <Host matchContents>
        <Menu
          label={<Image systemName="ellipsis" size={22} color={theme.acc} />}
          modifiers={[buttonStyle("glass"), buttonBorderShape("circle"), controlSize("extraLarge"), menuIndicator("hidden")]}
        >
          {items.map((item) => (
            <SwiftButton key={item.label} label={item.label} onPress={item.onPress} {...(item.icon.ios === undefined ? {} : { systemImage: item.icon.ios })} />
          ))}
        </Menu>
      </Host>
    </View>
  );
}

/** Material 3's menu over the split button, in the company's surface: icon and text, 48 dp rows. */
function AndroidMenu({ items, open, onClose }: { items: readonly MenuItem[]; open: boolean; onClose: () => void }) {
  const theme = useTheme();
  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable accessibilityLabel="Cerrar el menú" style={styles.scrim} onPress={onClose}>
        <View accessibilityRole="menu" style={[styles.menu, { backgroundColor: theme.fill }]}>
          {items.map((item) => (
            <Pressable
              key={item.label}
              accessibilityRole="menuitem"
              android_ripple={{ color: theme.line }}
              onPress={() => {
                onClose();
                item.onPress();
              }}
              style={styles.item}
            >
              <Icon name={item.icon} color={theme.ink2} size={22} />
              <Text style={[type.body, { color: theme.ink }]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}

/**
 * The step of the day where the thumb reaches, over the tabs (canvas «Botón en el pulgar»). iPhone: a capsule and «…» with the
 * system's menu. Android: Material 3 Expressive's split button, the action and its menu.
 */
export function ThumbButton({ label, sub = null, onPress, menu = [], moreLabel = "Más marcas" }: ThumbButtonProps) {
  const theme = useTheme();
  const press = usePressScale();
  const [open, setOpen] = useState(false);
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: withSpring(open ? "180deg" : "0deg", SPRING.fast) }] }));
  const split = ANDROID && menu.length > 0;
  const main = (
    <Animated.View style={[styles.grow, press.style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sub === null ? label : `${label}. ${sub}`}
        onPress={onPress}
        onPressIn={() => {
          press.onPressIn();
          tapFeel();
        }}
        onPressOut={press.onPressOut}
        android_ripple={{ color: theme.onAcc + "33" }}
        style={[
          ANDROID ? styles.androidMain : styles.iosMain,
          { backgroundColor: theme.acc },
          split ? styles.splitLeft : null,
          ANDROID ? null : styles.shadow,
        ]}
      >
        <Text style={[ANDROID ? styles.androidLabel : styles.iosLabel, { color: theme.onAcc }]}>{label}</Text>
        {sub !== null && !ANDROID ? <Text style={[styles.sub, { color: theme.onAcc }]}>{sub}</Text> : null}
      </Pressable>
    </Animated.View>
  );

  if (!ANDROID) {
    return (
      <View style={styles.row}>
        {main}
        {menu.length > 0 ? <IosMore items={menu} label={moreLabel} /> : null}
      </View>
    );
  }
  return (
    <View style={[styles.row, styles.split]}>
      {main}
      {split ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={moreLabel}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            setOpen(true);
          }}
          android_ripple={{ color: theme.onAcc + "33" }}
          style={[styles.splitRight, { backgroundColor: theme.acc }]}
        >
          <Animated.View style={turn}>
            <Icon name={{ ios: "chevron.down", android: "keyboard_arrow_down" }} color={theme.onAcc} size={24} />
          </Animated.View>
        </Pressable>
      ) : null}
      {split ? (
        <AndroidMenu
          items={menu}
          open={open}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  split: { gap: 2 },
  grow: { flex: 1 },
  iosMain: { height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  androidMain: { height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", paddingHorizontal: 20, overflow: "hidden" },
  splitLeft: { borderTopRightRadius: 8, borderBottomRightRadius: 8 },
  splitRight: { width: 64, height: 64, borderTopLeftRadius: 8, borderBottomLeftRadius: 8, borderTopRightRadius: 32, borderBottomRightRadius: 32, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  shadow: { boxShadow: "0 6px 18px rgba(0,0,0,0.14)" },
  iosLabel: { fontSize: 17, lineHeight: 21, fontWeight: "600" },
  androidLabel: { fontSize: 17, lineHeight: 22, fontWeight: "500" },
  sub: { fontSize: 13, lineHeight: 16, opacity: 0.85 },
  more: { width: 58, height: 58, alignItems: "center", justifyContent: "center" },
  scrim: { flex: 1, justifyContent: "flex-end", alignItems: "flex-end", paddingRight: 16, paddingBottom: 176 },
  menu: { width: 230, borderRadius: 16, paddingVertical: 8, boxShadow: "0 6px 18px rgba(0,0,0,0.18)" },
  item: { height: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
});
