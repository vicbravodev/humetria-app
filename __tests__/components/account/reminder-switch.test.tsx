import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { ReminderSwitch } from "../../../components/account/reminder-switch";
import { remindersOn, setReminders } from "../../../lib/reminders";

jest.mock("../../../lib/components/Toggle", () => {
  const { Switch } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Toggle: ({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) => (
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} />
    ),
  };
});
jest.mock("../../../lib/reminders", () => ({ remindersOn: jest.fn(), setReminders: jest.fn(() => Promise.resolve()) }));

let client: QueryClient;

async function show() {
  client = new QueryClient();
  await render(
    <QueryClientProvider client={client}>
      <ReminderSwitch />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(remindersOn).mockResolvedValue(true);
});

describe("Recordatorios de marcaje", () => {
  it("is on until the person turns it off", async () => {
    await show();
    expect(await screen.findByRole("switch", { checked: true })).toBeTruthy();
  });

  it("starts as the person left it", async () => {
    jest.mocked(remindersOn).mockResolvedValue(false);
    await show();
    expect(await screen.findByRole("switch", { checked: false })).toBeTruthy();
  });

  it("turns off and takes the reminders away", async () => {
    await show();
    await fireEvent(await screen.findByLabelText("Recordatorios de marcaje"), "valueChange", false);

    expect(setReminders).toHaveBeenCalledWith(false);
    expect(await screen.findByRole("switch", { checked: false })).toBeTruthy();
  });

  it("turns on again and puts them back as Hoy reads the day", async () => {
    jest.mocked(remindersOn).mockResolvedValue(false);
    await show();
    const invalidate = jest.spyOn(client, "invalidateQueries");
    await fireEvent(await screen.findByLabelText("Recordatorios de marcaje"), "valueChange", true);

    expect(setReminders).toHaveBeenCalledWith(true);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["home"] });
  });
});
