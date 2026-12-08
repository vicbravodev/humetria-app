import { Circle, HStack, Image, ProgressView, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  activityBackgroundTint,
  background,
  environment,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  offset,
  opacity,
  padding,
  shapes,
  strokeBorder,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { createLiveActivity, type LiveActivityLayout } from "expo-widgets";

import type { DayGlance } from "../lib/glance";
import { H_ARC } from "../lib/h-arc";

/** What the Live Activity draws with: the day, and the h of the symbol as dots (the layout runs alone, it cannot import). */
export type DayActivityProps = DayGlance & typeof H_ARC;

/**
 * The open day on the locked screen and the Dynamic Island, dressed in the company: its color and initials, the time worked
 * running on its own, the arc of Hoy and what comes next (the canvas' «Actividad en vivo y widget», approved 2026-12-08).
 * A tap opens Hoy: it never marks.
 */
function DayActivityLayout(props: DayActivityProps): LiveActivityLayout {
  "widget";
  function arc(size: number, color: string, track: number) {
    const height = size * props.ratio;
    const dot = size * props.dot;
    const count = props.arch.length / 2;
    const filled = Math.round(props.share * count);
    function dots(points: number[], lit: number) {
      const out = [];
      for (let index = 0; index < points.length / 2; index += 1) {
        const x = (points[index * 2] ?? 0) * size - dot / 2;
        const y = (points[index * 2 + 1] ?? 0) * height - dot / 2;
        out.push(<Circle key={`${String(lit)}-${String(index)}`} modifiers={[frame({ width: dot, height: dot }), foregroundStyle(color), opacity(index < lit ? 1 : track), offset({ x, y })]} />);
      }
      return out;
    }
    return (
      <ZStack alignment="topLeading" modifiers={[frame({ width: size, height, alignment: "topLeading" })]}>
        {dots(props.stem, 0)}
        {dots(props.arch, filled)}
      </ZStack>
    );
  }
  function timer(size: number, weight: "semibold" | "medium", color: string) {
    const style = [font({ size, weight }), monospacedDigit(), foregroundStyle(color), lineLimit(1), environment("locale", "es_MX")];
    if (props.timerFrom === "") return <Text modifiers={style}>{props.worked}</Text>;
    return <Text date={new Date(props.timerFrom)} dateStyle="timer" modifiers={style} />;
  }
  const next = props.next === "" ? props.detail : `Siguiente: ${props.next.toLowerCase()}`;
  function stepDot(kind: string) {
    if (kind === "done") return <Circle modifiers={[frame({ width: 10, height: 10 }), foregroundStyle(props.soft)]} />;
    if (kind === "next") return <Circle modifiers={[frame({ width: 12, height: 12 }), foregroundStyle("#00000000"), strokeBorder({ content: props.soft, style: { lineWidth: 2.5 } })]} />;
    return <Circle modifiers={[frame({ width: 7, height: 7 }), foregroundStyle("#5B6370")]} />;
  }
  const steps = props.steps.map((step) => (
    <VStack key={step.name} spacing={4} modifiers={[frame({ maxWidth: 200 })]}>
      <ZStack modifiers={[frame({ height: 12 })]}>{stepDot(step.kind)}</ZStack>
      <Text modifiers={[font({ size: 13, weight: "semibold" }), foregroundStyle(step.kind === "todo" ? "#9AA1AB" : "#FFFFFF"), lineLimit(1)]}>{step.name}</Text>
      <Text modifiers={[font({ size: 12 }), monospacedDigit(), foregroundStyle("#9AA1AB"), lineLimit(1)]}>{step.kind === "next" ? "sigue" : step.time === "" ? " " : step.time}</Text>
    </VStack>
  ));
  const symbol = props.state === "on_break" ? "fork.knife" : "briefcase.fill";
  const spanish = environment("locale", "es_MX");
  return {
    banner: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ horizontal: 16, vertical: 14 }), activityBackgroundTint(props.band), foregroundStyle(props.onBand), spanish]}>
        <HStack spacing={12}>
          <VStack alignment="leading" spacing={2}>
            <HStack spacing={8}>
              <Text modifiers={[font({ size: 12, weight: "heavy" }), foregroundStyle(props.band), frame({ width: 26, height: 26 }), background("#FFFFFF", shapes.roundedRectangle({ cornerRadius: 8 }))]}>{props.initials}</Text>
              <Text modifiers={[font({ size: 14, weight: "medium" }), opacity(0.85), lineLimit(1)]}>{props.company}</Text>
            </HStack>
            {timer(40, "semibold", props.onBand)}
            <Text modifiers={[font({ size: 15, weight: "medium" }), lineLimit(1)]}>{`${props.status} ${props.since}`}</Text>
          </VStack>
          <Spacer />
          {arc(62, props.onBand, 0.24)}
        </HStack>
        <ProgressView value={props.share} modifiers={[tint(props.onBand)]} />
        <HStack>
          <Text modifiers={[font({ size: 13, weight: "medium" }), opacity(0.85), lineLimit(1)]}>{next}</Text>
          <Spacer />
          <Text modifiers={[font({ size: 13, weight: "medium" }), opacity(0.85)]}>Toque para abrir Hoy</Text>
        </HStack>
      </VStack>
    ),
    compactLeading: (
      <HStack spacing={4} modifiers={[padding({ leading: 2 })]}>
        <Image systemName={symbol} size={14} color={props.soft} />
        <Text modifiers={[font({ size: 14, weight: "semibold" }), foregroundStyle(props.soft), lineLimit(1)]}>{props.initials}</Text>
      </HStack>
    ),
    compactTrailing: timer(15, "semibold", props.soft),
    minimal: <Image systemName={symbol} size={14} color={props.soft} />,
    expandedLeading: arc(44, props.soft, 0.3),
    expandedCenter: (
      <VStack alignment="leading" spacing={0}>
        <Text modifiers={[font({ size: 17, weight: "semibold" })]}>{props.status}</Text>
        <Text modifiers={[font({ size: 14, weight: "medium" }), foregroundStyle("#9AA1AB"), lineLimit(1)]}>{`${props.company} · ${props.since}`}</Text>
      </VStack>
    ),
    expandedTrailing: timer(30, "semibold", props.soft),
    expandedBottom: (
      <VStack spacing={10} modifiers={[padding({ top: 6 }), spanish]}>
        <HStack alignment="top" spacing={0}>{steps}</HStack>
        <Text modifiers={[font({ size: 13, weight: "medium" }), foregroundStyle("#9AA1AB")]}>Toque para abrir Hoy</Text>
      </VStack>
    ),
  };
}

export interface DayActivityHandle {
  update: (props: DayGlance) => Promise<void>;
  end: (dismissalPolicy: "default" | "immediate") => Promise<void>;
}

interface NativeActivity {
  update: (props: DayActivityProps) => Promise<void>;
  end: (dismissalPolicy: "default" | "immediate") => Promise<void>;
}

/** The day plus the arc's dots, which the layout cannot import. */
function handle(activity: NativeActivity): DayActivityHandle {
  return { update: (props) => activity.update({ ...props, ...H_ARC }), end: (policy) => activity.end(policy) };
}

const factory = createLiveActivity<DayActivityProps>("DayActivity", DayActivityLayout);

/** The Live Activity of the day: one at a time, found again after the app restarts. */
const DayActivity = {
  start: (props: DayGlance, url: string): DayActivityHandle => handle(factory.start({ ...props, ...H_ARC }, url)),
  getInstances: (): DayActivityHandle[] => factory.getInstances().map(handle),
};

export default DayActivity;
