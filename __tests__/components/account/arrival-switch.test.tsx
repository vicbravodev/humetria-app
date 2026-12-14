import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Alert, type AlertButton, Platform } from "react-native";

import { ArrivalSwitch } from "../../../components/account/arrival-switch";
import { ApiError } from "../../../lib/api";
import { arrivalOn, turnArrival } from "../../../lib/arrival";
import { fetchPunch, type PunchScreen } from "../../../lib/punch";

// The switch as the platform draws it: React Native's, also where iOS uses SwiftUI's.
jest.mock("../../../lib/components/Toggle", () => {
  const { Switch } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Toggle: ({ label, value, disabled, onChange }: { label: string; value: boolean; disabled?: boolean; onChange: (value: boolean) => void }) => (
      <Switch accessibilityLabel={label} value={value} disabled={disabled ?? false} onValueChange={onChange} />
    ),
  };
});
jest.mock("../../../lib/arrival", () => ({ arrivalOn: jest.fn(), turnArrival: jest.fn() }));
jest.mock("../../../lib/punch", () => ({ fetchPunch: jest.fn() }));

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const ZONES = [{ latitude: 19.4, longitude: -99.1, radius: 80 }];
const PUNCH: PunchScreen = { now: "2026-12-08T15:00:00Z", center: "CEDIS", timezone: "America/Mexico_City", mode: "onsite", marks: [], next: ["start"], qrTypes: [], zones: ZONES, agreement: null };

const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(arrivalOn).mockResolvedValue(false);
  jest.mocked(fetchPunch).mockResolvedValue(PUNCH);
  jest.mocked(turnArrival).mockResolvedValue("on");
});

async function toggle(value: boolean) {
  await fireEvent(await screen.findByLabelText("Recordarme marcar al llegar"), "valueChange", value);
}

/** Presses a button of the notice shown before the system's prompt. */
async function press(text: string) {
  const buttons: AlertButton[] = alert.mock.calls.at(-1)?.[2] ?? [];
  const button = buttons.find((candidate) => candidate.text === text);
  await act(async () => {
    button?.onPress?.();
    await Promise.resolve();
  });
}

/** Turns it on as the person does: the switch, then «Continuar» on the notice where there is one (Android). */
async function turnOn() {
  await toggle(true);
  await press("Continuar");
}

/** Runs the steps with Android's rules, then gives the platform back: the switch is drawn as on iPhone throughout. */
async function asAndroid(steps: () => Promise<void>) {
  const os = jest.replaceProperty(Platform, "OS", "android");
  try {
    await steps();
  } finally {
    os.restore();
  }
}

describe("Recordarme marcar al llegar", () => {
  it("starts as the person left it", async () => {
    jest.mocked(arrivalOn).mockResolvedValue(true);
    await render(<ArrivalSwitch session={SESSION} />);

    expect(await screen.findByRole("switch", { checked: true })).toBeTruthy();
    expect(arrivalOn).toHaveBeenCalledWith("alba");
  });

  it("turns on with the zones of the person's center and says how it works", async () => {
    await render(<ArrivalSwitch session={SESSION} />);
    await turnOn();

    expect(fetchPunch).toHaveBeenCalledWith("alba", "s-1");
    expect(turnArrival).toHaveBeenCalledWith("alba", true, ZONES);
    expect(await screen.findByRole("switch", { checked: true })).toBeTruthy();
    expect(screen.getByText("Le avisamos al llegar a su centro, una vez al día. Su ubicación no sale del teléfono.")).toBeTruthy();
  });

  it("says how to allow the location always when the person did not", async () => {
    jest.mocked(turnArrival).mockResolvedValue("denied");
    await render(<ArrivalSwitch session={SESSION} />);
    await turnOn();

    expect(await screen.findByText("Para avisarle al llegar, permita la ubicación «Siempre» para Humetría en Ajustes.")).toBeTruthy();
    expect(screen.getByRole("switch", { checked: false })).toBeTruthy();
  });

  it("says when the center has no zones yet", async () => {
    jest.mocked(turnArrival).mockResolvedValue("no_zones");
    await render(<ArrivalSwitch session={SESSION} />);
    await turnOn();

    expect(await screen.findByText("Su centro aún no tiene zonas en el mapa: no hay dónde avisarle.")).toBeTruthy();
  });

  it("turns off without asking the server", async () => {
    jest.mocked(arrivalOn).mockResolvedValue(true);
    jest.mocked(turnArrival).mockResolvedValue("off");
    await render(<ArrivalSwitch session={SESSION} />);
    await screen.findByRole("switch", { checked: true });
    await toggle(false);

    expect(fetchPunch).not.toHaveBeenCalled();
    expect(turnArrival).toHaveBeenCalledWith("alba", false, []);
    expect(await screen.findByRole("switch", { checked: false })).toBeTruthy();
  });

  it("says when the zones could not be read", async () => {
    jest.mocked(fetchPunch).mockRejectedValue(new ApiError("network_error", 0));
    await render(<ArrivalSwitch session={SESSION} />);
    await turnOn();

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(turnArrival).not.toHaveBeenCalled();
  });

  // Google Play (background location): a notice in the app, in the normal use, before the system's prompt; it says the
  // location is used with the app closed and for what.
  it("tells, before the system asks, that the location is used with the app closed and only for the reminder", async () => {
    await render(<ArrivalSwitch session={SESSION} />);
    await asAndroid(() => toggle(true));

    expect(alert).toHaveBeenCalledWith(
      "Recordarme marcar al llegar",
      "Humetría usa su ubicación aunque la app esté cerrada o no la esté usando, solo para avisarle cuando llega a su centro de trabajo y recordarle marcar su entrada. Esa ubicación no sale del teléfono ni la recibe su empresa. En el siguiente paso, permita la ubicación todo el tiempo.",
      [expect.objectContaining({ text: "Ahora no", style: "cancel" }), expect.objectContaining({ text: "Continuar" })],
    );
    expect(fetchPunch).not.toHaveBeenCalled();
    expect(turnArrival).not.toHaveBeenCalled();
  });

  it("asks nothing of the system and stays off when the person says «Ahora no»", async () => {
    await render(<ArrivalSwitch session={SESSION} />);
    await asAndroid(async () => {
      await toggle(true);
      await press("Ahora no");
    });

    expect(fetchPunch).not.toHaveBeenCalled();
    expect(turnArrival).not.toHaveBeenCalled();
    expect(screen.getByRole("switch", { checked: false })).toBeTruthy();
  });

  // App Review 5.1.1(iv): on iPhone no screen of the app may come before the system's prompt with a way to decline or words
  // that steer the answer; the system's own prompt, with the purpose string, says what the location is for.
  it("goes straight to the system's prompt on iPhone, with no notice of its own", async () => {
    await render(<ArrivalSwitch session={SESSION} />);
    await toggle(true);

    expect(alert).not.toHaveBeenCalled();
    expect(fetchPunch).toHaveBeenCalledWith("alba", "s-1");
    expect(turnArrival).toHaveBeenCalledWith("alba", true, ZONES);
  });

  it("turns off without the notice", async () => {
    jest.mocked(arrivalOn).mockResolvedValue(true);
    jest.mocked(turnArrival).mockResolvedValue("off");
    await render(<ArrivalSwitch session={SESSION} />);
    await screen.findByRole("switch", { checked: true });
    await toggle(false);

    expect(alert).not.toHaveBeenCalled();
  });
});
