import type { ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";

import { DURATION } from "../motion";
import { useTheme } from "../tokens";
import { Icon, type IconName } from "./Icon";

export interface DialogButton {
  label: string;
  onPress: () => void;
  /** iPhone's filled capsule: the step the question is about. */
  primary?: boolean;
  danger?: boolean;
}

interface DialogProps {
  title: string;
  body?: string;
  /** What the person chooses inside the dialog, under the body (Material's radio list). */
  children?: ReactNode;
  buttons: readonly DialogButton[];
  /** Material 3's icon over the title (Android only). */
  icon?: IconName;
}

/**
 * The system's dialog, drawn as the canvas does: iPhone's alert of iOS 26 (rounded card, capsule buttons side by side) and
 * Material 3's on Android (headline, body, text buttons at the end, sentence case: never in capitals).
 */
export function Dialog({ title, body, buttons, icon, children }: DialogProps) {
  const theme = useTheme();
  const android = Platform.OS === "android";
  return (
    <Animated.View entering={FadeIn.duration(DURATION.tap)} style={[StyleSheet.absoluteFill, styles.scrim, { backgroundColor: android ? "rgba(0,0,0,0.32)" : "rgba(0,0,0,0.28)" }]}>
      <Animated.View
        entering={ZoomIn.duration(DURATION.change)}
        accessibilityViewIsModal
        style={android ? [styles.android, { backgroundColor: theme.fill }] : [styles.ios, { backgroundColor: theme.dark ? theme.card : "rgba(255,255,255,0.96)" }]}
      >
        {android && icon !== undefined ? (
          <View style={styles.icon}>
            <Icon name={icon} color={theme.acc} size={24} />
          </View>
        ) : null}
        <Text accessibilityRole="header" style={[android ? styles.androidTitle : styles.iosTitle, { color: theme.ink }, android && icon !== undefined ? styles.center : null]}>{title}</Text>
        {body === undefined ? null : <Text style={[android ? styles.androidBody : styles.iosBody, { color: theme.ink2 }]}>{body}</Text>}
        {children}
        <View style={android ? styles.androidButtons : styles.iosButtons}>
          {buttons.map((button) => {
            const color = button.danger === true ? theme.danger : android ? theme.acc : button.primary === true ? "#FFFFFF" : theme.ink;
            return (
              <Pressable
                key={button.label}
                accessibilityRole="button"
                onPress={button.onPress}
                android_ripple={{ color: theme.line }}
                style={({ pressed }) => [
                  android ? styles.androidButton : styles.iosButton,
                  !android ? { backgroundColor: button.primary === true ? (button.danger === true ? theme.danger : theme.acc) : theme.fill } : null,
                  pressed && !android ? styles.pressed : null,
                ]}
              >
                <Text style={[android ? styles.androidLabel : styles.iosLabel, { color: !android && button.primary === true ? "#FFFFFF" : color }]}>{button.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scrim: { alignItems: "center", justifyContent: "center", paddingHorizontal: Platform.OS === "android" ? 28 : 34 },
  ios: { width: "100%", maxWidth: 360, paddingTop: 22, paddingHorizontal: 18, paddingBottom: 16, borderRadius: 34, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 25, shadowOffset: { width: 0, height: 20 } },
  android: { width: "100%", maxWidth: 360, padding: 24, borderRadius: 28 },
  icon: { alignItems: "center", marginBottom: 16 },
  center: { textAlign: "center" },
  iosTitle: { marginHorizontal: 6, fontSize: 17, lineHeight: 22, fontWeight: "600" },
  iosBody: { marginHorizontal: 6, marginTop: 6, marginBottom: 18, fontSize: 15, lineHeight: 20 },
  iosButtons: { flexDirection: "row", gap: 10 },
  iosButton: { flex: 1, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  iosLabel: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  androidTitle: { fontSize: 24, lineHeight: 32 },
  androidBody: { marginTop: 16, fontSize: 14, lineHeight: 20 },
  androidButtons: { flexDirection: "row", justifyContent: "flex-end", flexWrap: "wrap", gap: 8, marginTop: 24 },
  androidButton: { height: 40, paddingHorizontal: 16, borderRadius: 20, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  androidLabel: { fontSize: 14, lineHeight: 20, fontWeight: "500", letterSpacing: 0.1 },
  pressed: { opacity: 0.75 },
});
