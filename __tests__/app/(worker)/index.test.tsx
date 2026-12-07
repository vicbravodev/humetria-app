import { render, screen } from "@testing-library/react-native";

import Home from "../../../app/(worker)/index";
import { colors } from "../../../lib/tokens";

describe("Home", () => {
  it("greets the worker with the company name", async () => {
    await render(<Home />);

    expect(screen.getByText(/Constructora Acme/)).toBeTruthy();
  });

  it("shows the attendance status card", async () => {
    await render(<Home />);

    expect(screen.getByText("No ha marcado hoy")).toBeTruthy();
  });

  it("renders the attendance status inside a card", async () => {
    await render(<Home />);

    expect(screen.getByTestId("attendance-card")).toHaveStyle({
      backgroundColor: colors.light.card,
      borderColor: colors.light.border,
    });
  });

  it("lists at least one pending item", async () => {
    await render(<Home />);

    expect(screen.getAllByTestId("pending-item").length).toBeGreaterThanOrEqual(
      1,
    );
  });
});
