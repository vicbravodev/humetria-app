import { fireEvent, render, screen } from "@testing-library/react-native";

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

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(arrivalOn).mockResolvedValue(false);
  jest.mocked(fetchPunch).mockResolvedValue(PUNCH);
  jest.mocked(turnArrival).mockResolvedValue("on");
});

async function toggle(value: boolean) {
  await fireEvent(await screen.findByLabelText("Recordarme marcar al llegar"), "valueChange", value);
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
    await toggle(true);

    expect(fetchPunch).toHaveBeenCalledWith("alba", "s-1");
    expect(turnArrival).toHaveBeenCalledWith("alba", true, ZONES);
    expect(await screen.findByRole("switch", { checked: true })).toBeTruthy();
    expect(screen.getByText("Le avisamos al llegar a su centro, una vez al día. Su ubicación no sale del teléfono.")).toBeTruthy();
  });

  it("says how to allow the location always when the person did not", async () => {
    jest.mocked(turnArrival).mockResolvedValue("denied");
    await render(<ArrivalSwitch session={SESSION} />);
    await toggle(true);

    expect(await screen.findByText("Para avisarle al llegar, permita la ubicación «Siempre» para Humetría en Ajustes.")).toBeTruthy();
    expect(screen.getByRole("switch", { checked: false })).toBeTruthy();
  });

  it("says when the center has no zones yet", async () => {
    jest.mocked(turnArrival).mockResolvedValue("no_zones");
    await render(<ArrivalSwitch session={SESSION} />);
    await toggle(true);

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
    await toggle(true);

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(turnArrival).not.toHaveBeenCalled();
  });
});
