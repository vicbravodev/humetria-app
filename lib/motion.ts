import { Easing, FadeIn, FadeInDown, FadeInLeft, FadeInRight, ReduceMotion, ZoomIn } from "react-native-reanimated";

/*
 * The app's motion (agreed with Victor, 2026-12-08): a touch answers in 150 ms, what changes in 250 ms, what fills (the arc,
 * the bars) in 600 ms, all easing out without bounce. Only opacity and transforms move, on the UI thread. With «reduce
 * motion» on the phone, Reanimated keeps only the end state (ReduceMotion.System). Nothing delays the step of marking.
 */

export const DURATION = { tap: 150, change: 250, fill: 600 } as const;

/** Between one row and the next as a list enters; the eighth row and after enter together. */
const STAGGER = 30;
const MAX_STAGGER = 8;

export function staggerDelay(index: number): number {
  return Math.min(Math.max(index, 0), MAX_STAGGER) * STAGGER;
}

/** Fast at first, settling at the end: things arrive, they do not bounce. */
export const EASE_OUT = Easing.out(Easing.cubic);

/** A row or a card that enters: it rises a little and appears, after the ones before it. */
export function enterRow(index: number) {
  return FadeInDown.duration(DURATION.change)
    .delay(staggerDelay(index))
    .withInitialValues({ opacity: 0, translateY: 8 })
    .reduceMotion(ReduceMotion.System);
}

/** What replaces something in place: only a fade. */
export function enterFade(delay = 0) {
  return FadeIn.duration(DURATION.change).delay(delay).reduceMotion(ReduceMotion.System);
}

/** The check of a mark recorded: it pops in with a soft spring, the one place that springs. */
export function enterPop() {
  return ZoomIn.springify().damping(14).stiffness(180).reduceMotion(ReduceMotion.System);
}

/** Another week, a step to the side: it comes in from the side it is on (the week before, from the left). */
export function enterFrom(direction: 1 | -1) {
  const from = direction === 1 ? FadeInRight : FadeInLeft;
  return from.duration(DURATION.change).easing(EASE_OUT).withInitialValues({ opacity: 0, translateX: 24 * direction }).reduceMotion(ReduceMotion.System);
}
