import { type ReactNode, useEffect, useState } from "react";
import { type LayoutChangeEvent, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";

import { warningFeel } from "../feel";
import { DURATION, EASE_OUT, REDUCED_FADE, SPRINGS } from "../motion";
import type { BrandedPalette } from "../brand";
import { readableOn } from "../contrast";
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
  const appear = useAppear(android);
  // Canvas DsMovimiento: a dialog vibrates only when it asks to erase something (a danger step), with the warning.
  const erases = buttons.some((button) => button.danger === true);
  useEffect(() => {
    if (erases) warningFeel();
  }, [erases]);
  const look = dialogLook(theme, android);
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => { buttons.find((button) => button.primary !== true)?.onPress(); }}>
    <Animated.View testID="dialog-scrim" entering={FadeIn.duration(DURATION.change)} style={[StyleSheet.absoluteFill, styles.scrim, { backgroundColor: look.scrim }]}>
      <Animated.View
        testID="dialog-card"
        accessibilityViewIsModal
        style={[android ? styles.android : styles.ios, { backgroundColor: look.card }, look.edge === null ? null : { borderWidth: StyleSheet.hairlineWidth, borderColor: look.edge }, appear]}
      >
        {android && icon !== undefined ? (
          <View style={styles.icon}>
            <Icon name={icon} color={theme.acc} size={24} />
          </View>
        ) : null}
        <Text accessibilityRole="header" style={[android ? styles.androidTitle : styles.iosTitle, { color: theme.ink }, android && icon !== undefined ? styles.center : null]}>{title}</Text>
        {body === undefined ? null : <Text style={[android ? styles.androidBody : styles.iosBody, { color: theme.ink2 }]}>{body}</Text>}
        {children}
        <Buttons buttons={buttons} android={android} look={look} />
      </Animated.View>
    </Animated.View>
    </Modal>
  );
}

/**
 * A button's text: on iPhone's filled capsule, its measured «on» color; otherwise a text button in the action's color (red when
 * it erases), lifted until it reads at 4.5:1 on the card (round 5: a filled gray capsule inside the round card read as two
 * outlines, and the action's blue gave 4.22:1 on the dark card).
 */
export function buttonColor(theme: BrandedPalette, look: DialogLook, button: DialogButton, android: boolean): string {
  if (!android && button.primary === true) return button.danger === true ? look.onDanger : look.onPrimary;
  return readableOn(button.danger === true ? theme.danger : theme.acc, look.card);
}

/** What the dialog is painted with: its card, the veil behind it and, in the dark on iPhone, the edge that lifts it. */
export interface DialogLook {
  card: string;
  scrim: string;
  edge: string | null;
  onPrimary: string;
  onDanger: string;
}

/**
 * The canvas «Diálogos»: an opaque card (without the system's blur, a translucent one let the screen behind read through the
 * text) over a veil of 32 % in the light look; in the dark look the veil is deeper and iPhone's card is the raised gray with
 * a hairline, so it never melts into the cards behind. Text on a filled button is its measured «on» color, at 4.5:1.
 */
export function dialogLook(theme: BrandedPalette, android: boolean): DialogLook {
  const onDanger = theme.dark ? "#000000" : "#FFFFFF";
  if (android) {
    return { card: theme.fill, scrim: theme.dark ? "rgba(0,0,0,0.6)" : "rgba(0,0,0,0.32)", edge: null, onPrimary: theme.onAcc, onDanger };
  }
  return theme.dark
    ? { card: "#2C2C2E", scrim: "rgba(0,0,0,0.5)", edge: "#48484A", onPrimary: theme.onAcc, onDanger }
    : { card: "#FFFFFF", scrim: "rgba(0,0,0,0.32)", edge: null, onPrimary: theme.onAcc, onDanger };
}

/** iPhone's capsule inner padding and Material's text-button padding, on each side of the label. */
const IOS_PAD = 8;
const ANDROID_PAD = 16;
const IOS_GAP = 10;
const ANDROID_GAP = 8;

/**
 * Whether the buttons must go one under the other, as the system does: iPhone stacks its alert's capsules when a label does
 * not fit in half of the row, and Material stacks its text buttons at the end when they do not fit in one row. A label is
 * never broken into two lines (it looked doubled).
 */
export function mustStack(android: boolean, row: number, labels: readonly number[]): boolean {
  if (row <= 0 || labels.length < 2) return false;
  if (android) {
    const total = labels.reduce((sum, width) => sum + width + ANDROID_PAD * 2, 0) + ANDROID_GAP * (labels.length - 1);
    return total > row;
  }
  const half = (row - IOS_GAP * (labels.length - 1)) / labels.length;
  return labels.some((width) => width + IOS_PAD * 2 > half);
}

/** The dialog's buttons: side by side when they fit, else stacked with the step first and «Cancelar» last. */
function Buttons({ buttons, android, look }: { buttons: readonly DialogButton[]; android: boolean; look: DialogLook }) {
  const theme = useTheme();
  const [row, setRow] = useState(0);
  const [labels, setLabels] = useState<readonly number[]>([]);
  const measured = labels.length === buttons.length && labels.every((width) => width > 0);
  const stacked = measured && mustStack(android, row, labels);
  const shown = stacked ? [...buttons].reverse() : buttons;
  const onLabel = (index: number) => (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    setLabels((current) => buttons.map((_, at) => (at === index ? width : (current[at] ?? 0))));
  };
  return (
    <View
      testID="dialog-buttons"
      onLayout={(event) => { setRow(event.nativeEvent.layout.width); }}
      style={android ? (stacked ? styles.androidStacked : styles.androidButtons) : stacked ? styles.iosStacked : styles.iosButtons}
    >
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.measure}>
        {buttons.map((button, index) => (
          <Text key={button.label} testID={`dialog-measure-${String(index)}`} onLayout={onLabel(index)} style={android ? styles.androidLabel : styles.iosLabel}>
            {button.label}
          </Text>
        ))}
      </View>
      {shown.map((button) => {
        const color = buttonColor(theme, look, button, android);
        return (
          <Pressable
            key={button.label}
            accessibilityRole="button"
            onPress={button.onPress}
            android_ripple={{ color: theme.line }}
            style={({ pressed }) => [
              android ? styles.androidButton : [styles.iosButton, stacked ? styles.iosButtonStacked : null],
              !android ? { backgroundColor: button.primary === true ? (button.danger === true ? theme.danger : theme.acc) : "transparent" } : null,
              pressed && !android ? styles.pressed : null,
            ]}
          >
            <Text numberOfLines={1} style={[android ? styles.androidLabel : styles.iosLabel, { color }]}>
              {button.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * How the card arrives (canvas «Diálogos»): iPhone's alert from 1.15 to 1 while it fades in; Material's grows from 85 % with
 * the effects spring (1600). With «reduce motion» it only fades.
 */
function useAppear(android: boolean) {
  const reduced = useReducedMotion();
  const shown = useSharedValue(0);
  const grown = useSharedValue(0);
  useEffect(() => {
    shown.value = withTiming(1, { duration: reduced ? REDUCED_FADE : DURATION.change, easing: EASE_OUT });
    grown.value = reduced ? 1 : android ? withSpring(1, SPRINGS.android.effects) : withTiming(1, { duration: DURATION.change, easing: EASE_OUT });
  }, [android, grown, reduced, shown]);
  return useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ scale: android ? 0.85 + 0.15 * grown.value : 1.15 - 0.15 * grown.value }],
  }));
}

const styles = StyleSheet.create({
  scrim: { alignItems: "center", justifyContent: "center", paddingHorizontal: Platform.OS === "android" ? 28 : 34 },
  ios: { width: "100%", maxWidth: 360, paddingTop: 22, paddingHorizontal: 18, paddingBottom: 16, borderRadius: 34, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 25, shadowOffset: { width: 0, height: 20 } },
  android: { width: "100%", maxWidth: 360, padding: 24, borderRadius: 28 },
  icon: { alignItems: "center", marginBottom: 16 },
  center: { textAlign: "center" },
  iosTitle: { marginHorizontal: 6, fontSize: 17, lineHeight: 22, fontWeight: "600" },
  iosBody: { marginHorizontal: 6, marginTop: 6, marginBottom: 18, fontSize: 15, lineHeight: 20 },
  iosButtons: { flexDirection: "row", gap: IOS_GAP },
  iosStacked: { flexDirection: "column", gap: IOS_GAP },
  iosButton: { flex: 1, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", paddingHorizontal: IOS_PAD },
  iosButtonStacked: { flex: 0, alignSelf: "stretch" },
  iosLabel: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  androidTitle: { fontSize: 24, lineHeight: 32 },
  androidBody: { marginTop: 16, fontSize: 14, lineHeight: 20 },
  androidButtons: { flexDirection: "row", justifyContent: "flex-end", gap: ANDROID_GAP, marginTop: 24 },
  androidStacked: { flexDirection: "column", alignItems: "flex-end", gap: ANDROID_GAP, marginTop: 24 },
  androidButton: { height: 40, paddingHorizontal: ANDROID_PAD, borderRadius: 20, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  androidLabel: { fontSize: 14, lineHeight: 20, fontWeight: "500", letterSpacing: 0.1 },
  pressed: { opacity: 0.75 },
  /** Off-screen copy of the labels, at their natural width, to know if they fit side by side. */
  measure: { position: "absolute", left: 0, top: 0, opacity: 0, alignItems: "flex-start" },
});
