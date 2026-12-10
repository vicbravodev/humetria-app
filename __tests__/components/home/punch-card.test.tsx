import { render, screen } from "@testing-library/react-native";

import { PunchCard } from "../../../components/home/punch-card";
import type { CardCell } from "../../../lib/day-card";

jest.mock("expo-local-authentication", () => ({
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2 },
  supportedAuthenticationTypesAsync: jest.fn(() => Promise.resolve([2])),
  isEnrolledAsync: jest.fn(() => Promise.resolve(true)),
}));

const cells: CardCell[] = [
  { type: "start", label: "Entrada", time: "9:22", state: "done", proof: ["key", "zone"], note: null },
  { type: "break_start", label: "Comida", time: "14:01", state: "done", proof: ["key", "zone"], note: null },
  { type: "break_end", label: "Regreso", time: "15:01", state: "warn", proof: ["key", "out"], note: null },
  { type: "end", label: "Salida", time: null, state: "next", proof: [], note: null },
];

describe("PunchCard", () => {
  it("shows each box with its time, and «Sigue» on the next one", async () => {
    await render(<PunchCard cells={cells} flagged={1} />);

    expect(screen.getByText("Marcas de hoy")).toBeTruthy();
    expect(screen.getByText("9:22")).toBeTruthy();
    expect(screen.getByText("Sigue")).toBeTruthy();
  });

  it("says in amber how many marks RH will see flagged", async () => {
    await render(<PunchCard cells={cells} flagged={1} />);

    expect(screen.getByText("1 marca señalada")).toBeTruthy();
  });

  it("reads each box in words: the kind, the time and what proved it", async () => {
    await render(<PunchCard cells={cells} flagged={1} />);

    expect(await screen.findByLabelText("Regreso, 15:01, con Face ID, fuera de la zona")).toBeTruthy();
    expect(screen.getByLabelText("Salida, sigue")).toBeTruthy();
  });
});
