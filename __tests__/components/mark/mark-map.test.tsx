import { render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";

import { MarkMap } from "../../../components/mark/mark-map";

jest.mock("expo-maps", () => {
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return { AppleMaps: { View: (): ReactNode => <View /> } };
});

describe("MarkMap", () => {
  // Android draws the tiles beyond their box: without clipping, the map runs under the time and the words below it.
  it("keeps the map inside its own height", async () => {
    await render(<MarkMap at={{ latitude: 19.0, longitude: -103.9 }} zone={null} label="Su marca" height={300} />);

    expect(StyleSheet.flatten(screen.getByLabelText("Su marca").props.style)).toMatchObject({ height: 300, overflow: "hidden" });
  });
});
