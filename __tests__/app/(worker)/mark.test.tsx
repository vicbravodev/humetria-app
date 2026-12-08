import { render, screen } from "@testing-library/react-native";

import Mark from "../../../app/(worker)/mark";
import { useToday } from "../../../hooks/use-today";
import type { AttendanceState } from "../../../types/worker";

jest.mock("../../../hooks/use-today");

const mockedUseToday = jest.mocked(useToday);

function setAttendance(attendance: AttendanceState) {
  mockedUseToday.mockReturnValue({
    companyName: "Constructora Acme",
    attendance,
    pending: [],
  });
}

describe("Mark", () => {
  it("shows 'Marcar entrada' when the day has not started", async () => {
    setAttendance("not_started");
    await render(<Mark />);

    expect(screen.getByText("Marcar entrada")).toBeTruthy();
  });

  it("only enables the entry button when the day has not started", async () => {
    setAttendance("not_started");
    await render(<Mark />);

    expect(screen.getByRole("button", { name: "Marcar entrada" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Marcar salida" })).toBeDisabled();
  });

  it("enables exit and break start while working", async () => {
    setAttendance("working");
    await render(<Mark />);

    expect(screen.getByRole("button", { name: "Marcar entrada" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Marcar salida" })).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Iniciar descanso" }),
    ).toBeEnabled();
  });
});
