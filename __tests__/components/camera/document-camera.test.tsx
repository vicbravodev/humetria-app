import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking, Text } from "react-native";

import { DocumentCamera } from "../../../components/camera/document-camera";

let mockPermission: { granted: boolean; canAskAgain: boolean } = { granted: false, canAskAgain: true };
const mockRequest = jest.fn();

jest.mock("expo-camera", () => {
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  const { useImperativeHandle } = jest.requireActual<typeof import("react")>("react");
  return {
    useCameraPermissions: () => [mockPermission, mockRequest],
    CameraView: ({ ref }: { ref?: React.Ref<{ takePictureAsync: () => Promise<{ uri: string; width: number; height: number }> }> }) => {
      useImperativeHandle(ref, () => ({ takePictureAsync: () => Promise.resolve({ uri: "file:///cache/photo.jpg", width: 3024, height: 4032 }) }));
      return <Text>Cámara</Text>;
    },
  };
});

const REASON = "Para fotografiar el comprobante de su gasto. Solo usa la cámara mientras toma la foto.";
const AIM = "Encuadre el comprobante completo, con buena luz";
const onTaken = jest.fn();
const onCancel = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockPermission = { granted: false, canAskAgain: true };
});

describe("DocumentCamera", () => {
  it("says what this camera is for, in the words of the screen that opened it", async () => {
    await render(<DocumentCamera reason={REASON} aim={AIM} onTaken={onTaken} onCancel={onCancel} />);

    expect(screen.getByText(REASON)).toBeTruthy();
  });

  it("hands the photo with its size, so a screen can check its pixels", async () => {
    mockPermission = { granted: true, canAskAgain: true };
    await render(<DocumentCamera reason={REASON} aim={AIM} onTaken={onTaken} onCancel={onCancel} />);

    await fireEvent.press(screen.getByRole("button", { name: "Tomar foto" }));

    expect(onTaken).toHaveBeenCalledWith("file:///cache/photo.jpg", { width: 3024, height: 4032 });
  });

  it("frames the photo with the words of the screen that opened it", async () => {
    mockPermission = { granted: true, canAskAgain: true };
    await render(<DocumentCamera reason={REASON} aim={AIM} onTaken={onTaken} onCancel={onCancel} />);

    expect(screen.getByText(AIM)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tomar foto" })).toBeTruthy();
  });

  it("says why it needs the camera and goes on to the phone's own question, without pushing to allow it", async () => {
    await render(<DocumentCamera reason={REASON} aim={AIM} onTaken={onTaken} onCancel={onCancel} />);

    expect(screen.queryByText(/permit/i)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));

    expect(mockRequest).toHaveBeenCalled();
  });

  it("sends the person to the phone's settings once it said no for good", async () => {
    mockPermission = { granted: false, canAskAgain: false };
    const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue();
    await render(<DocumentCamera reason={REASON} aim={AIM} onTaken={onTaken} onCancel={onCancel} />);

    await fireEvent.press(screen.getByRole("button", { name: "Abrir ajustes" }));

    expect(openSettings).toHaveBeenCalled();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it("shows no way out before the phone's question, as Apple asks", async () => {
    await render(<DocumentCamera reason={REASON} aim={AIM} onTaken={onTaken} onCancel={onCancel} />);

    expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
  });

  it("lets the person leave once the phone no longer asks", async () => {
    mockPermission = { granted: false, canAskAgain: false };
    await render(<DocumentCamera reason={REASON} aim={AIM} onTaken={onTaken} onCancel={onCancel} />);

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));

    expect(onCancel).toHaveBeenCalled();
  });

  describe("with other ways under the shutter (Fotos, Factura XML…)", () => {
    const extras = <Text>Factura XML</Text>;

    it("draws them under the shutter once the camera works", async () => {
      mockPermission = { granted: true, canAskAgain: true };
      await render(<DocumentCamera reason={REASON} aim={AIM} onTaken={onTaken} onCancel={onCancel} extras={extras} />);

      expect(screen.getByText("Factura XML")).toBeTruthy();
    });

    it("draws them once the phone no longer asks, so the person can still go on without the camera", async () => {
      mockPermission = { granted: false, canAskAgain: false };
      await render(<DocumentCamera reason={REASON} aim={AIM} onTaken={onTaken} onCancel={onCancel} extras={extras} />);

      expect(screen.getByText("Factura XML")).toBeTruthy();
    });

    it("never draws them before the phone's question: «Continuar» is the only button there (5.1.1(iv))", async () => {
      await render(<DocumentCamera reason={REASON} aim={AIM} onTaken={onTaken} onCancel={onCancel} extras={extras} />);

      expect(screen.queryByText("Factura XML")).toBeNull();
      expect(screen.getAllByRole("button")).toHaveLength(1);
    });
  });
});
