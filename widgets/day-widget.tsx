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
  // «2 min, 57 s», «1 h, 5 min»: a timer's «2:57» read as hours.
  function elapsed(size: number, weight: "semibold" | "regular") {
    const style = [font({ size, weight }), monospacedDigit(), lineLimit(1), environment("locale", "es_MX")];
    if (props.timerFrom === "") return <Text modifiers={style}>{props.worked === "" ? " " : props.worked}</Text>;
    return <Text date={new Date(props.timerFrom)} dateStyle="relative" modifiers={style} />;
  }
  const next = props.next === "" ? props.detail : `Sig.: ${props.next.toLowerCase()}`;
  const status = props.status === "" ? props.title : props.status;
  // iOS draws «Please adopt containerBackground API» instead of a widget without one, the locked screen's included.
  const clear = containerBackground("#00000000", "widget");
  if (context.widgetFamily === "accessoryInline") return <Text modifiers={[environment("locale", "es_MX"), clear, widgetURL(props.url)]}>{props.since === "" ? status : `${status} ${props.since}`}</Text>;
  if (context.widgetFamily === "accessoryRectangular") {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[clear, widgetURL(props.url), environment("locale", "es_MX")]}>
        <HStack spacing={6}>
          {arc(16, "#FFFFFF", "#5E5E5E")}
          <Text modifiers={[font({ size: 15, weight: "bold" }), lineLimit(1)]}>{status}</Text>
        </HStack>
        {props.since === "" ? <Text modifiers={[font({ size: 14 }), lineLimit(1)]}>{props.detail}</Text> : elapsed(14, "regular")}
        <Text modifiers={[font({ size: 14 }), opacity(0.8), lineLimit(1)]}>{next}</Text>
      </VStack>
    );
  }
  return (
    <VStack alignment="leading" spacing={0} modifiers={[containerBackground(props.band, "widget"), foregroundStyle(props.onBand), widgetURL(props.url)]}>
      <HStack alignment="top">
        <Text modifiers={[font({ size: 13, weight: "heavy" }), foregroundStyle(props.band), frame({ width: 28, height: 28 }), background("#FFFFFF", shapes.roundedRectangle({ cornerRadius: 8 }))]}>{props.initials}</Text>
        <Spacer />
        {arc(36, props.onBand, props.bandTrack)}
      </HStack>
      <Spacer />
      <Text modifiers={[font({ size: 15, weight: "semibold" }), lineLimit(1)]}>{status}</Text>
      {props.state === "working" || props.state === "on_break" ? elapsed(24, "semibold") : <Text modifiers={[font({ size: 13 }), lineLimit(2)]}>{props.detail}</Text>}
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
  bandTrack: "#5BA59D",
  soft: "#0B7A6F",
  softDim: "#063D38",
  status: "",
  since: "",
  worked: "",
  timerFrom: "",
  markedAt: "",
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
