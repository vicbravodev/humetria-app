import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";

import { CameraAsk } from "../../../components/camera/camera-ask";

const onAllow = jest.fn();
const onCancel = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
});

describe("CameraAsk", () => {
  it("says why the camera is needed and asks for it while the phone can still ask", async () => {
    await render(<CameraAsk reason="Para leer el código QR de su centro." canAsk onAllow={onAllow} onCancel={onCancel} />);

    expect(screen.getByText("Permita la cámara")).toBeTruthy();
    expect(screen.getByText("Para leer el código QR de su centro.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Permitir la cámara" }));

    expect(onAllow).toHaveBeenCalled();
  });

  it("sends the person to the phone's settings once it said no for good, since asking again does nothing", async () => {
    const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue();
    await render(<CameraAsk reason="Para leer el código QR de su centro." canAsk={false} onAllow={onAllow} onCancel={onCancel} />);

    expect(screen.queryByRole("button", { name: "Permitir la cámara" })).toBeNull();
    expect(screen.getByText("Actívela en los ajustes del teléfono, en Permisos, Cámara.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Abrir ajustes" }));

    expect(openSettings).toHaveBeenCalled();
    expect(onAllow).not.toHaveBeenCalled();
  });

  it("lets the person leave", async () => {
    await render(<CameraAsk reason="Para leer el código QR de su centro." canAsk onAllow={onAllow} onCancel={onCancel} />);

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));

    expect(onCancel).toHaveBeenCalled();
  });
});
