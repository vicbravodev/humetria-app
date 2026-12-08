import { HStack, Image, Text, VStack } from "@expo/ui/swift-ui";
import { font, foregroundStyle, padding } from "@expo/ui/swift-ui/modifiers";
import { createLiveActivity, type LiveActivityLayout } from "expo-widgets";

import type { DayGlance } from "../lib/glance";

/** The open day on the locked screen and the Dynamic Island: its state and the next step, never the hours worked. */
function DayActivityLayout(props: DayGlance): LiveActivityLayout {
  "widget";
  const symbol = props.state === "on_break" ? "fork.knife" : "briefcase.fill";
  return {
    banner: (
      <HStack spacing={12} modifiers={[padding({ all: 16 })]}>
        <Image systemName={symbol} size={28} color="#1F7A6B" />
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ size: 17, weight: "semibold" })]}>{props.title}</Text>
          <Text modifiers={[font({ size: 15 }), foregroundStyle({ type: "hierarchical", style: "secondary" })]}>{props.detail}</Text>
          {props.next === null ? null : <Text modifiers={[font({ size: 15, weight: "medium" }), foregroundStyle("#1F7A6B")]}>{`Siguiente: ${props.next}`}</Text>}
        </VStack>
      </HStack>
    ),
    compactLeading: <Image systemName={symbol} color="#3FB8A2" />,
    compactTrailing: <Text modifiers={[font({ size: 13, weight: "medium" })]}>{props.state === "on_break" ? "Comida" : "Trabajando"}</Text>,
    minimal: <Image systemName={symbol} color="#3FB8A2" />,
    expandedLeading: <Image systemName={symbol} size={28} color="#3FB8A2" />,
    expandedCenter: <Text modifiers={[font({ size: 17, weight: "semibold" })]}>{props.title}</Text>,
    expandedBottom: <Text modifiers={[font({ size: 15 })]}>{props.next === null ? props.detail : `${props.detail} · Siguiente: ${props.next}`}</Text>,
  };
}

export interface DayActivityHandle {
  update: (props: DayGlance) => Promise<void>;
  end: (dismissalPolicy: "default" | "immediate") => Promise<void>;
}

const factory = createLiveActivity<DayGlance>("DayActivity", DayActivityLayout);

/** The Live Activity of the day: one at a time, found again after the app restarts. */
const DayActivity = {
  start: (props: DayGlance, url: string): DayActivityHandle => factory.start(props, url),
  getInstances: (): DayActivityHandle[] => factory.getInstances(),
};

export default DayActivity;
