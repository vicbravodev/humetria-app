import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking, Platform } from "react-native";

import { CameraAsk } from "../../../components/camera/camera-ask";

const onAllow = jest.fn();
const onCancel = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
});

describe("CameraAsk", () => {
  it("says why the camera is needed and goes on to the phone's own question while it can still ask", async () => {
    await render(<CameraAsk reason="Para leer el código QR de su centro." canAsk onAllow={onAllow} onCancel={onCancel} />);

    expect(screen.getByText("Uso de la cámara")).toBeTruthy();
    expect(screen.getByText("Para leer el código QR de su centro.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));

    expect(onAllow).toHaveBeenCalled();
  });

  it("sends the person to the phone's settings once it said no for good, since asking again does nothing", async () => {
    const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue();
    await render(<CameraAsk reason="Para leer el código QR de su centro." canAsk={false} onAllow={onAllow} onCancel={onCancel} />);

    expect(screen.queryByRole("button", { name: "Continuar" })).toBeNull();
    expect(screen.getByText("Actívela en Ajustes, en Humetría, Cámara.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Abrir ajustes" }));

    expect(openSettings).toHaveBeenCalled();
    expect(onAllow).not.toHaveBeenCalled();
  });

  it("names Android's own path to the camera setting", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await render(<CameraAsk reason="Para leer el código QR de su centro." canAsk={false} onAllow={onAllow} onCancel={onCancel} />);

    expect(screen.getByText("Actívela en los ajustes del teléfono, en Permisos, Cámara.")).toBeTruthy();
  });

  // App Review 5.1.1(iv): the screen before the phone's question may not push the person to say yes.
  it("never words its button or title as granting the permission", async () => {
    await render(<CameraAsk reason="Para leer el código QR de su centro." canAsk onAllow={onAllow} onCancel={onCancel} />);

    expect(screen.queryByText(/permit/i)).toBeNull();
  });

  // Apple's pre-alert rule: one button that goes on to the phone's question, and no way to leave before it.
  it("offers only «Continuar» while the phone can still ask", async () => {
    await render(<CameraAsk reason="Para leer el código QR de su centro." canAsk onAllow={onAllow} onCancel={onCancel} />);

    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
  });

  it("lets the person leave once the phone no longer asks", async () => {
    await render(<CameraAsk reason="Para leer el código QR de su centro." canAsk={false} onAllow={onAllow} onCancel={onCancel} />);

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));

    expect(onCancel).toHaveBeenCalled();
  });
});
