import { Platform } from "react-native";
import { Easing, FadeIn, FadeInDown, FadeInLeft, FadeInRight, Keyframe, ReduceMotion, ZoomIn } from "react-native-reanimated";

/*
 * The app's motion (canvas «Movimiento», v3): a touch answers in 150 ms, what changes in 250 ms, what fills (the h, the bars)
 * in 600 ms, on Material's emphasized curve. What travels uses springs: SwiftUI's on iPhone, Material 3 Expressive's on
 * Android. Only the stamp and the checks spring with a bounce: the one festive moment. Only opacity and transforms move, on
 * the UI thread. With «reduce motion» everything becomes a 150 ms fade. Nothing delays the step of marking.
 */

export const DURATION = { tap: 150, change: 250, fill: 600 } as const;

/** Between one row and the next as a list enters; the eighth row and after enter together. */
const STAGGER = 30;
const MAX_STAGGER = 8;

export function staggerDelay(index: number): number {
  return Math.min(Math.max(index, 0), MAX_STAGGER) * STAGGER;
}

/** Material's emphasized curve, cubic-bezier(0.2, 0, 0, 1): fast at first, settling long at the end. */
export const EASE_OUT = Easing.bezier(0.2, 0, 0, 1);

/** With «reduce motion», what would travel or spring only fades, this fast. */
export const REDUCED_FADE = 150;

interface Spring {
  stiffness: number;
  damping: number;
  mass: number;
}

const spring = (stiffness: number, damping: number): Spring => ({ stiffness, damping, mass: 1 });

/**
 * iPhone: SwiftUI's springs (tap: response 0.3 s, damping 0.86; spatial: smooth; festive: bouncy 0.5 s, 0.62).
 * Android: Material 3 Expressive's spatial (default 380 / 0.8, fast 800 / 0.6) and effects (1600 and 3800, no bounce).
 */
export const SPRINGS = {
  ios: { tap: spring(438.6, 36), spatial: spring(195, 27.9), festive: spring(158, 15.6), effects: spring(195, 27.9), fast: spring(438.6, 36), pop: spring(158, 15.6) },
  android: { tap: spring(3800, 123.3), spatial: spring(380, 31.2), fast: spring(800, 33.9), effects: spring(1600, 80), festive: spring(380, 31.2), pop: spring(3800, 123.3) },
} as const satisfies Record<"ios" | "android", Record<"tap" | "spatial" | "fast" | "effects" | "festive" | "pop", Spring>>;

/** The springs of this platform. */
export const SPRING = Platform.OS === "android" ? SPRINGS.android : SPRINGS.ios;

/** A row or a card that enters: it rises a little and appears, after the ones before it. */
export function enterRow(index: number) {
  return FadeInDown.duration(DURATION.change)
    .delay(staggerDelay(index))
    .withInitialValues({ opacity: 0, translateY: 8 })
    .reduceMotion(ReduceMotion.System);
}

/** A time that lands in its box of the card: it rises 10 px into it (canvas «La tarjeta: una marca queda»). */
export function enterCell() {
  return FadeInDown.duration(DURATION.change).easing(EASE_OUT).withInitialValues({ opacity: 0, translateY: 10 }).reduceMotion(ReduceMotion.System);
}

/** What replaces something in place: only a fade. */
export function enterFade(delay = 0) {
  return FadeIn.duration(DURATION.change).delay(delay).reduceMotion(ReduceMotion.System);
}

/** The check of a verified step pops in as its step ends: bouncy on iPhone, Material's fast effects spring on Android. */
export function enterPop() {
  return ZoomIn.springify().stiffness(SPRING.pop.stiffness).damping(SPRING.pop.damping).reduceMotion(ReduceMotion.System);
}

/** Another week, a step to the side: it comes in from the side it is on (the week before, from the left). */
export function enterFrom(direction: 1 | -1) {
  const from = direction === 1 ? FadeInRight : FadeInLeft;
  return from.duration(DURATION.change).easing(EASE_OUT).withInitialValues({ opacity: 0, translateX: 24 * direction }).reduceMotion(ReduceMotion.System);
}

/**
 * A bar of Semana fills from the left (canvas «Semana: las barras»): 600 ms, one after the other every 30 ms (eight at most).
 * The bar needs `transformOrigin: "left"` so it grows from its start.
 */
export function growFromLeft(index: number) {
  return new Keyframe({
    0: { transform: [{ scaleX: 0 }] },
    100: { transform: [{ scaleX: 1 }], easing: EASE_OUT },
  })
    .duration(DURATION.fill)
    .delay(staggerDelay(index))
    .reduceMotion(ReduceMotion.System);
}
