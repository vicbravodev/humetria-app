import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";

import { DocumentCamera } from "../../../components/onboarding/document-camera";

let mockPermission: { granted: boolean; canAskAgain: boolean } = { granted: false, canAskAgain: true };
const mockRequest = jest.fn();

jest.mock("expo-camera", () => {
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    useCameraPermissions: () => [mockPermission, mockRequest],
    CameraView: () => <Text>Cámara</Text>,
  };
});

const onTaken = jest.fn();
const onCancel = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockPermission = { granted: false, canAskAgain: true };
});

describe("DocumentCamera", () => {
  it("says why it needs the camera and goes on to the phone's own question, without pushing to allow it", async () => {
    await render(<DocumentCamera onTaken={onTaken} onCancel={onCancel} />);

    expect(screen.queryByText(/permit/i)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));

    expect(mockRequest).toHaveBeenCalled();
  });

  it("sends the person to the phone's settings once it said no for good", async () => {
    mockPermission = { granted: false, canAskAgain: false };
    const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue();
    await render(<DocumentCamera onTaken={onTaken} onCancel={onCancel} />);

    await fireEvent.press(screen.getByRole("button", { name: "Abrir ajustes" }));

    expect(openSettings).toHaveBeenCalled();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it("lets the person leave before the camera", async () => {
    await render(<DocumentCamera onTaken={onTaken} onCancel={onCancel} />);

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));

    expect(onCancel).toHaveBeenCalled();
  });
});
