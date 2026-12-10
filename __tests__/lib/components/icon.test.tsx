import { render } from "@testing-library/react-native";
import * as ReactNative from "react-native";
import { SymbolView } from "expo-symbols";

import { Icon, ICONS } from "../../../lib/components/Icon";

jest.mock("expo-symbols", () => ({ SymbolView: jest.fn(() => null) }));

describe("Icon on Android with large text (round 5: the glyphs came out cut at the top)", () => {
  it("grows its box with the text, since Material's glyph is a letter that grows with it", async () => {
    jest.replaceProperty(ReactNative.Platform, "OS", "android");
    await render(<Icon name={ICONS.warn} color="#000000" size={14} />);

    // Jest's window reports a text size of 2.
    expect(jest.mocked(SymbolView)).toHaveBeenLastCalledWith(expect.objectContaining({ size: 14, style: { width: 28, height: 28 } }), undefined);
  });

  it("keeps the box on iPhone, whose symbols are images", async () => {
    jest.replaceProperty(ReactNative.Platform, "OS", "ios");
    await render(<Icon name={ICONS.warn} color="#000000" size={14} />);

    expect(jest.mocked(SymbolView)).toHaveBeenLastCalledWith({ name: ICONS.warn, tintColor: "#000000", size: 14 }, undefined);
  });
});
