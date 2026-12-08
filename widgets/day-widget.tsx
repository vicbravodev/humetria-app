import { Circle, HStack, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  background,
  environment,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  offset,
  opacity,
  shapes,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import type { DayGlance } from "../lib/glance";
import { H_ARC } from "../lib/h-arc";

type DayWidgetProps = DayGlance & typeof H_ARC;

/**
 * «Mi día» on the home and the locked screen, dressed in the company: its color and initials, the state, the time worked and
 * the next step (the canvas' «Actividad en vivo y widget», approved 2026-12-08). A tap opens Hoy.
 */
function DayWidgetLayout(props: DayWidgetProps, context: WidgetEnvironment) {
  "widget";
  function arc(size: number, color: string, track: number) {
    const height = size * props.ratio;
    const dot = size * props.dot;
    const filled = Math.round(props.share * (props.arch.length / 2));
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
  function timer(size: number) {
    const style = [font({ size, weight: "semibold" }), monospacedDigit(), lineLimit(1), environment("locale", "es_MX")];
    if (props.timerFrom === "") return <Text modifiers={style}>{props.worked === "" ? " " : props.worked}</Text>;
    return <Text date={new Date(props.timerFrom)} dateStyle="timer" modifiers={style} />;
  }
  const next = props.next === "" ? props.detail : `Sig.: ${props.next.toLowerCase()}`;
  const status = props.status === "" ? props.title : props.status;
  if (context.widgetFamily === "accessoryInline") return <Text modifiers={[environment("locale", "es_MX")]}>{props.since === "" ? status : `${status} ${props.since}`}</Text>;
  if (context.widgetFamily === "accessoryRectangular") {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(props.url)]}>
        <HStack spacing={6}>
          {arc(16, "#FFFFFF", 0.3)}
          <Text modifiers={[font({ size: 15, weight: "bold" }), lineLimit(1)]}>{status}</Text>
        </HStack>
        <Text modifiers={[font({ size: 14 }), monospacedDigit(), lineLimit(1)]}>{props.since === "" ? props.detail : `${props.worked} ${props.since}`}</Text>
        <Text modifiers={[font({ size: 14 }), opacity(0.8), lineLimit(1)]}>{next}</Text>
      </VStack>
    );
  }
  return (
    <VStack alignment="leading" spacing={0} modifiers={[containerBackground(props.band, "widget"), foregroundStyle(props.onBand), widgetURL(props.url)]}>
      <HStack alignment="top">
        <Text modifiers={[font({ size: 13, weight: "heavy" }), foregroundStyle(props.band), frame({ width: 28, height: 28 }), background("#FFFFFF", shapes.roundedRectangle({ cornerRadius: 8 }))]}>{props.initials}</Text>
        <Spacer />
        {arc(34, props.onBand, 0.24)}
      </HStack>
      <Spacer />
      <Text modifiers={[font({ size: 15, weight: "semibold" }), lineLimit(1)]}>{status}</Text>
      {props.state === "working" || props.state === "on_break" ? timer(34) : <Text modifiers={[font({ size: 13 }), lineLimit(2)]}>{props.detail}</Text>}
      {next === "" ? null : <Text modifiers={[font({ size: 13, weight: "medium" }), opacity(0.85), lineLimit(1)]}>{next}</Text>}
    </VStack>
  );
}

const EMPTY: DayGlance = {
  state: "none",
  title: "Abra Humetría para ver su día",
  detail: "",
  next: "",
  url: "humetria://",
  markUrl: "",
  company: "Humetría",
  initials: "H",
  band: "#0B7A6F",
  onBand: "#FFFFFF",
  soft: "#0B7A6F",
  status: "",
  since: "",
  worked: "",
  timerFrom: "",
  share: 0,
  steps: [],
};

const widget = createWidget<DayWidgetProps>("DayWidget", DayWidgetLayout, { ...EMPTY, ...H_ARC });

/** «Mi día»: what the widget shows now, replaced each time the day changes. */
const DayWidget = {
  show: (props: DayGlance): void => {
    widget.updateSnapshot({ ...props, ...H_ARC });
  },
};

export default DayWidget;
