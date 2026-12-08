import { Image, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import { containerBackground, font, foregroundStyle, lineLimit, widgetURL } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import type { DayGlance } from "../lib/glance";

/** «Mi día» on the home and the locked screen: the state of the day and its next step; a tap opens that step. */
function DayWidgetLayout(props: DayGlance, environment: WidgetEnvironment) {
  "widget";
  const symbol = props.state === "on_break" ? "fork.knife" : props.state === "working" ? "briefcase.fill" : "clock";
  if (environment.widgetFamily === "accessoryInline") return <Text>{props.next === "" ? props.title : `${props.title} · ${props.next}`}</Text>;
  if (environment.widgetFamily === "accessoryRectangular") {
    return (
      <VStack alignment="leading" spacing={1}>
        <Text modifiers={[font({ size: 15, weight: "semibold" })]}>{props.title}</Text>
        <Text modifiers={[lineLimit(1)]}>{props.next === "" ? props.detail : props.next}</Text>
      </VStack>
    );
  }
  return (
    <VStack alignment="leading" spacing={4} modifiers={[containerBackground({ type: "material", material: "regular" }, "widget"), widgetURL(props.url)]}>
      <Image systemName={symbol} size={22} color="#1F7A6B" />
      <Spacer />
      <Text modifiers={[font({ size: 17, weight: "semibold" }), lineLimit(2)]}>{props.title}</Text>
      <Text modifiers={[font({ size: 13 }), foregroundStyle({ type: "hierarchical", style: "secondary" }), lineLimit(1)]}>{props.detail}</Text>
      {props.next === "" ? null : <Text modifiers={[font({ size: 13, weight: "medium" }), foregroundStyle("#1F7A6B"), lineLimit(1)]}>{props.next}</Text>}
    </VStack>
  );
}

const widget = createWidget<DayGlance>("DayWidget", DayWidgetLayout, { state: "none", title: "Abra Humetría para ver su día", detail: "", next: "", url: "humetria://", markUrl: "" });

/** «Mi día»: what the widget shows now, replaced each time the day changes. */
const DayWidget = {
  show: (props: DayGlance): void => {
    widget.updateSnapshot(props);
  },
};

export default DayWidget;
