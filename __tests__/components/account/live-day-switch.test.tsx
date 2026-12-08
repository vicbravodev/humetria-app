import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";

import { LiveDaySwitch } from "../../../components/account/live-day-switch";
import { liveDayChoice, setLiveDay } from "../../../lib/live-day";

jest.mock("../../../lib/components/Toggle", () => {
  const { Switch } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Toggle: ({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) => (
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} />
    ),
  };
});
jest.mock("../../../lib/live-day", () => ({ liveDayChoice: jest.fn(), setLiveDay: jest.fn(() => Promise.resolve()) }));

const original = Platform.OS;
let client: QueryClient;

async function show() {
  client = new QueryClient();
  await render(
    <QueryClientProvider client={client}>
      <LiveDaySwitch />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = "ios";
  jest.mocked(liveDayChoice).mockResolvedValue(null);
});

afterAll(() => {
  Platform.OS = original;
});

// Victor, 2026-12-08: as «Recordarme marcar al llegar», the day on the locked screen is a switch in Cuenta.
describe("Mi jornada en la pantalla bloqueada", () => {
  it("is off until the person turns it on", async () => {
    await show();
    expect(await screen.findByRole("switch", { checked: false })).toBeTruthy();
  });

  it("starts as the person left it", async () => {
    jest.mocked(liveDayChoice).mockResolvedValue("on");
    await show();
    expect(await screen.findByRole("switch", { checked: true })).toBeTruthy();
  });

  it("turns on and puts the day there at once", async () => {
    await show();
    const invalidate = jest.spyOn(client, "invalidateQueries");
    await fireEvent(await screen.findByLabelText("Mi jornada en la pantalla bloqueada"), "valueChange", true);

    expect(setLiveDay).toHaveBeenCalledWith(true);
    expect(await screen.findByRole("switch", { checked: true })).toBeTruthy();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["home"] });
  });

  it("is the ongoing notification on Android", async () => {
    Platform.OS = "android";
    await show();
    expect(await screen.findByLabelText("Mi jornada en una notificación fija")).toBeTruthy();
  });
});
