import { render, screen } from "@testing-library/react-native";

import Home from "../../../app/(worker)/index";

describe("Home", () => {
  it("greets the worker with the company name", async () => {
    await render(<Home />);

    expect(screen.getByText(/Constructora Acme/)).toBeTruthy();
  });

  it("shows the attendance status card", async () => {
    await render(<Home />);

    expect(screen.getByText("No ha marcado hoy")).toBeTruthy();
  });

  it("lists at least one pending item", async () => {
    await render(<Home />);

    expect(screen.getAllByTestId("pending-item").length).toBeGreaterThanOrEqual(
      1,
    );
  });
});
