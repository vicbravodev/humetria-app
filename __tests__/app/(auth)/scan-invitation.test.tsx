import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { Linking } from "react-native";

import ScanInvitation from "../../../app/(auth)/scan-invitation";
import { API_BASE_URL } from "../../../lib/api";

const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockScanned = "https://humetria.com.mx/access/abc123";
let mockGranted = true;
const mockRequest = jest.fn();

jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace, back: mockBack }) }));
jest.mock("expo-camera", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    useCameraPermissions: () => [{ granted: mockGranted }, mockRequest],
    CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: (result: { data: string }) => void }): ReactNode => (
      <Pressable accessibilityRole="button" onPress={() => {
          onBarcodeScanned({ data: mockScanned });
        }}>
        <Text>Cámara</Text>
      </Pressable>
    ),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockScanned = "https://humetria.com.mx/access/abc123";
  mockGranted = true;
});

describe("ScanInvitation", () => {
  it("asks to aim at the invitation", async () => {
    await render(<ScanInvitation />);

    expect(screen.getByText("Apunte al código QR de su invitación")).toBeTruthy();
  });

  it("opens the invitation of a scanned link", async () => {
    await render(<ScanInvitation />);

    await fireEvent.press(screen.getByText("Cámara"));

    expect(mockReplace).toHaveBeenCalledWith({ pathname: "/link-entry", params: { token: "abc123" } });
  });

  it("opens the invitation of a scanned code", async () => {
    mockScanned = "K7Q4-MP2X";
    await render(<ScanInvitation />);

    await fireEvent.press(screen.getByText("Cámara"));

    expect(mockReplace).toHaveBeenCalledWith({ pathname: "/link-entry", params: { code: "K7Q4-MP2X" } });
  });

  it.each([
    ["the page in the browser", undefined],
    ["back when the browser does not open", new Error("no browser")],
  ])("opens the signup poster's link: %s", async (_case, failure) => {
    const openURL = failure === undefined
      ? jest.spyOn(Linking, "openURL").mockResolvedValue(undefined)
      : jest.spyOn(Linking, "openURL").mockRejectedValue(failure);
    mockScanned = `${API_BASE_URL}/alta/k7Pq3mZxR2tLw9Hd4Fb8Nc6Vy1Gs5Ke0`;
    await render(<ScanInvitation />);

    await fireEvent.press(screen.getByText("Cámara"));

    expect(openURL).toHaveBeenCalledWith(mockScanned);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalledTimes(1);
    openURL.mockRestore();
  });

  it("reads only once, though the camera reports the code many times", async () => {
    await render(<ScanInvitation />);

    await fireEvent.press(screen.getByText("Cámara"));
    await fireEvent.press(screen.getByText("Cámara"));

    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it("goes on to the phone's camera question when it is not allowed", async () => {
    mockGranted = false;
    await render(<ScanInvitation />);

    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));

    expect(mockRequest).toHaveBeenCalled();
  });

  it("cancels back to the welcome", async () => {
    await render(<ScanInvitation />);

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));

    expect(mockBack).toHaveBeenCalled();
  });
});
