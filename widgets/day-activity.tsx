import { Circle, HStack, Overlay, ProgressView, Rectangle, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  activityBackgroundTint,
  background,
  environment,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  multilineTextAlignment,
  offset,
  opacity,
  padding,
  shapes,
  strokeBorder,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { createLiveActivity, type LiveActivityEnvironment, type LiveActivityLayout } from "expo-widgets";

import type { DayGlance } from "../lib/glance";
import { H_ARC } from "../lib/h-arc";

/** What the Live Activity draws with: the day, and the h of the symbol as dots (the layout runs alone, it cannot import). */
export type DayActivityProps = DayGlance & typeof H_ARC;

/**
 * The open day on the locked screen and the Dynamic Island, dressed in the company: its color and initials, the time worked
 * running on its own, the arc of Hoy and what comes next (the canvas' «Actividad en vivo y widget», approved 2026-12-08).
 * A tap opens Hoy: it never marks.
 */
function DayActivityLayout(props: DayActivityProps, context: LiveActivityEnvironment): LiveActivityLayout {
  "widget";
  // Solid colors only: dots that overlap with transparency add up and the stroke looks beaded, as if cut.
  function arc(size: number, color: string, track: string) {
    const height = size * props.ratio;
    const dot = size * props.dot;
    const filled = Math.round(props.share * (props.arch.length / 2));
    function dots(points: number[], lit: number, name: string) {
      const out = [];
      for (let index = 0; index < points.length / 2; index += 1) {
        const x = (points[index * 2] ?? 0) * size - dot / 2;
        const y = (points[index * 2 + 1] ?? 0) * height - dot / 2;
        out.push(<Circle key={`${name}-${String(index)}`} modifiers={[frame({ width: dot, height: dot }), foregroundStyle(index < lit ? color : track), offset({ x, y })]} />);
      }
      return out;
    }
    return (
      <ZStack alignment="topLeading" modifiers={[frame({ width: size, height, alignment: "topLeading" })]}>
        {dots(props.stem, 0, "stem")}
        {dots(props.arch, filled, "arch")}
      </ZStack>
    );
  }
  // The running time: «2 min, 57 s», «1 h, 5 min» where there is room (a timer's «2:57» read as hours), the timer in the
  // compact island, where only it fits (as the Clock app does).
  function elapsed(size: number, color: string, align: "leading" | "trailing", style: "relative" | "timer") {
    const look = [font({ size, weight: "semibold" }), monospacedDigit(), foregroundStyle(color), lineLimit(1), multilineTextAlignment(align), environment("locale", "es_MX")];
    if (props.timerFrom === "") return <Text modifiers={look}>{props.worked}</Text>;
    return <Text date={new Date(props.timerFrom)} dateStyle={style} modifiers={look} />;
  }
  const ISLAND_TRACK = "#3A3F47";
  const GRAY = "#9AA1AB";
  const closed = props.state === "finished";
  // Past its stale date nothing updated it (the exit marked elsewhere, the app closed): it says so instead of a next step.
  const stale = context.isStale === true && !closed;
  const next = stale ? "Puede no estar al día" : props.next === "" ? props.detail : `Siguiente: ${props.next.toLowerCase()}`;
  function stepDot(kind: string) {
    if (kind === "done") return <Circle modifiers={[frame({ width: 10, height: 10 }), foregroundStyle(props.soft)]} />;
    if (kind === "next") return <Circle modifiers={[frame({ width: 12, height: 12 }), foregroundStyle("#000000"), strokeBorder({ content: props.soft, style: { lineWidth: 2.5 } })]} />;
    return <Circle modifiers={[frame({ width: 8, height: 8 }), foregroundStyle("#5B6370")]} />;
  }
  /** The line into a step: lit once taken, half lit while it runs, the track before. */
  function stretch(index: number) {
    const step = props.steps[index];
    if (step === undefined || index === 0) return "#00000000";
    if (step.kind === "done") return props.soft;
    return step.kind === "next" ? props.softDim : ISLAND_TRACK;
  }
  const last = props.steps.length - 1;
  const steps = props.steps.map((step, index) => (
    <VStack key={step.name} spacing={2} modifiers={[frame({ maxWidth: 400 })]}>
      <Overlay alignment="topLeading">
        <VStack spacing={2}>
          <Text modifiers={[font({ size: 11 }), frame({ height: 12 })]}> </Text>
          <ZStack modifiers={[frame({ height: 12 })]}>
            <HStack spacing={0}>
              <Rectangle modifiers={[frame({ maxWidth: 400, minHeight: 2, maxHeight: 2 }), foregroundStyle(stretch(index))]} />
              <Rectangle modifiers={[frame({ maxWidth: 400, minHeight: 2, maxHeight: 2 }), foregroundStyle(index === last ? "#00000000" : stretch(index + 1))]} />
            </HStack>
            {stepDot(step.kind)}
          </ZStack>
        </VStack>
        <Overlay.Content>
          <Text modifiers={[font({ size: 11, weight: "medium" }), monospacedDigit(), foregroundStyle(GRAY), lineLimit(1), frame({ width: 64, height: 12 }), offset({ x: -32, y: 0 })]}>{step.gap}</Text>
        </Overlay.Content>
      </Overlay>
      <Text modifiers={[font({ size: 13, weight: "semibold" }), foregroundStyle(step.kind === "todo" ? GRAY : "#FFFFFF"), lineLimit(1)]}>{step.name}</Text>
      <Text modifiers={[font({ size: 12 }), monospacedDigit(), foregroundStyle(GRAY), lineLimit(1)]}>{step.kind === "next" ? "sigue" : step.time === "" ? " " : step.time}</Text>
    </VStack>
  ));
  const spanish = environment("locale", "es_MX");
  return {
    banner: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ horizontal: 16, vertical: 14 }), activityBackgroundTint(props.band), foregroundStyle(props.onBand), spanish]}>
        <HStack alignment="center" spacing={12}>
          <VStack alignment="leading" spacing={2}>
            <HStack spacing={8}>
              <Text modifiers={[font({ size: 12, weight: "heavy" }), foregroundStyle(props.band), frame({ width: 26, height: 26 }), background("#FFFFFF", shapes.roundedRectangle({ cornerRadius: 8 }))]}>{props.initials}</Text>
              <Text modifiers={[font({ size: 14, weight: "medium" }), opacity(0.85), lineLimit(1)]}>{props.company}</Text>
            </HStack>
            {closed ? <Text modifiers={[font({ size: 34, weight: "semibold" }), monospacedDigit(), lineLimit(1)]}>{`${props.worked} trabajadas`}</Text> : elapsed(34, props.onBand, "leading", "relative")}
            <Text modifiers={[font({ size: 15, weight: "medium" }), lineLimit(1)]}>{closed ? props.status : `${props.status} ${props.since}`}</Text>
          </VStack>
          <Spacer />
          {arc(64, props.onBand, props.bandTrack)}
        </HStack>
        <ProgressView value={props.share} modifiers={[tint(props.onBand)]} />
        <HStack>
          <Text modifiers={[font({ size: 13, weight: "medium" }), opacity(0.85), lineLimit(1)]}>{next}</Text>
          <Spacer />
          <Text modifiers={[font({ size: 13, weight: "medium" }), opacity(0.85)]}>Toque para abrir Hoy</Text>
        </HStack>
      </VStack>
    ),
    // Tight to the camera: a timer takes all the width it is offered, so it gets a fixed one and sits against the edge.
    compactLeading: <ZStack modifiers={[padding({ leading: 4 })]}>{arc(19, props.soft, ISLAND_TRACK)}</ZStack>,
    compactTrailing: <ZStack modifiers={[frame({ width: 58, alignment: "trailing" }), padding({ trailing: 2 })]}>{elapsed(15, props.soft, "trailing", "timer")}</ZStack>,
    minimal: arc(19, props.soft, ISLAND_TRACK),
    expandedLeading: <ZStack modifiers={[padding({ leading: 6, top: 6 })]}>{arc(40, props.soft, ISLAND_TRACK)}</ZStack>,
    expandedCenter: (
      <VStack alignment="leading" spacing={1} modifiers={[frame({ maxWidth: 400, alignment: "leading" }), padding({ leading: 4 })]}>
        <Text modifiers={[font({ size: 16, weight: "semibold" }), lineLimit(1)]}>{props.status}</Text>
        <Text modifiers={[font({ size: 13, weight: "medium" }), foregroundStyle(GRAY), lineLimit(1)]}>{props.company}</Text>
      </VStack>
    ),
    expandedTrailing: <ZStack modifiers={[frame({ maxWidth: 150, alignment: "trailing" }), padding({ trailing: 6, top: 6 })]}>{elapsed(20, props.soft, "trailing", "relative")}</ZStack>,
    // The steps alone: the line «Toque para abrir Hoy» left no room for the times under the names.
    expandedBottom: <HStack alignment="top" spacing={0} modifiers={[padding({ top: 2, horizontal: 4, bottom: 4 }), spanish]}>{steps}</HStack>,
  };
}

/** Gone at once, or at a time within the 4 hours iOS keeps an ended Live Activity. */
export type DayActivityDismissal = "immediate" | { after: Date };

export interface DayActivityHandle {
  /** `stale`: when it stops being true unless the app updates it again; the layout says so then. */
  update: (props: DayGlance, stale: Date) => Promise<void>;
  /** `final`: what it says once ended, until it leaves the locked screen. */
  end: (dismissal: DayActivityDismissal, final?: DayGlance) => Promise<void>;
}

interface NativeActivity {
  update: (props: DayActivityProps, staleDate?: Date) => Promise<void>;
  end: (dismissalPolicy?: DayActivityDismissal, props?: DayActivityProps) => Promise<void>;
}

/** The day plus the arc's dots, which the layout cannot import. */
function handle(activity: NativeActivity): DayActivityHandle {
  return {
    update: (props, stale) => activity.update({ ...props, ...H_ARC }, stale),
    end: (dismissal, final) => (final === undefined ? activity.end(dismissal) : activity.end(dismissal, { ...final, ...H_ARC })),
  };
}

const factory = createLiveActivity<DayActivityProps>("DayActivity", DayActivityLayout);

/** The Live Activity of the day: one at a time, found again after the app restarts. */
const DayActivity = {
  start: (props: DayGlance, url: string, stale: Date): DayActivityHandle => handle(factory.start({ ...props, ...H_ARC }, url, stale)),
  getInstances: (): DayActivityHandle[] => factory.getInstances().map(handle),
};

export default DayActivity;
