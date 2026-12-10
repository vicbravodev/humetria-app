import { render, screen } from "@testing-library/react-native";

import { RollingClock } from "../../../lib/components/RollingClock";

describe("RollingClock (canvas «Cada minuto: las horas»)", () => {
  it("reads as one number, not digit by digit", async () => {
    await render(<RollingClock text="3:12" style={{ fontSize: 76, lineHeight: 80 }} />);

    expect(screen.getByLabelText("3:12")).toBeTruthy();
    expect(screen.getAllByTestId("rolling-digit").map((digit) => String(digit.props.children))).toEqual(["3", ":", "1", "2"]);
  });

  it("swaps only the digit that changed, so only that one rolls", async () => {
    const view = await render(<RollingClock text="3:12" style={{ fontSize: 76, lineHeight: 80 }} />);
    const before = screen.getAllByTestId("rolling-digit");

    await view.rerender(<RollingClock text="3:13" style={{ fontSize: 76, lineHeight: 80 }} />);
    const after = screen.getAllByTestId("rolling-digit");

    expect(screen.getByLabelText("3:13")).toBeTruthy();
    expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
    expect(after[3]).not.toBe(before[3]);
  });
});
