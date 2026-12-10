import { render, screen } from "@testing-library/react-native";

import { BodyText } from "../../../lib/components/BodyText";
import { IOS } from "../../../lib/palette";

describe("BodyText", () => {
  it("is the system's body in the ink color", async () => {
    await render(<BodyText>Hola</BodyText>);

    expect(screen.getByText("Hola")).toHaveStyle({ fontSize: 17, color: IOS.light.ink });
  });

  it("can be muted", async () => {
    await render(<BodyText muted>Hola</BodyText>);

    expect(screen.getByText("Hola")).toHaveStyle({ color: IOS.light.ink2 });
  });
});
