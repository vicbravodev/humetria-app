import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { authenticateAsync } from "expo-local-authentication";

import PasskeyLogin from "../../../app/(auth)/passkey-login";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { forgetDevice, readDevice, signIn } from "../../../lib/auth";

const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));
jest.mock("expo-local-authentication", () => ({
  authenticateAsync: jest.fn(),
  supportedAuthenticationTypesAsync: jest.fn(() => Promise.resolve([2])),
  isEnrolledAsync: jest.fn(() => Promise.resolve(true)),
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../../lib/auth");

const mockedAuthenticate = jest.mocked(authenticateAsync);
const mockedRead = jest.mocked(readDevice);
const mockedSignIn = jest.mocked(signIn);

const device = { slug: "acme", deviceKeyId: "id-1", publicKey: "pub", privateKey: "priv" };
const BUTTON = "Usar Face ID";

beforeEach(() => {
  jest.clearAllMocks();
  mockedRead.mockResolvedValue(device);
  mockedAuthenticate.mockResolvedValue({ success: true });
  useSession.setState({ session: null, expired: false });
});

describe("PasskeyLogin", () => {
  it("asks to enter with the key of this phone", async () => {
    await render(<PasskeyLogin />);

    expect(await screen.findByRole("header", { name: "Entre con su llave" })).toBeTruthy();
    expect(screen.getByText("El teléfono le pedirá su rostro, su huella o su código.")).toBeTruthy();
  });

  it("sends the person to their invitation when this phone is not registered", async () => {
    mockedRead.mockResolvedValue(null);
    await render(<PasskeyLogin />);

    expect(await screen.findByText(/Abra su enlace de invitación/)).toBeTruthy();
    expect(mockReplace).toHaveBeenCalledWith("/link-entry");
    expect(screen.queryByText(BUTTON)).toBeNull();
  });

  it("confirms identity, signs in and goes to the portal", async () => {
    mockedSignIn.mockResolvedValue({
      person: { firstName: "María", fullName: "María López" },
      session: { token: "s-2", idleMinutes: 30, expiresAt: "2026-12-07T20:00:00Z" },
    });
    await render(<PasskeyLogin />);

    await fireEvent.press(await screen.findByText(BUTTON));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/(worker)");
    });
    expect(mockedSignIn).toHaveBeenCalledWith("acme", "id-1");
    expect(useSession.getState().session).toEqual({
      slug: "acme",
      name: "María López",
      token: "s-2",
    });
  });

  it("lets a key in the hardware ask for the face or the finger itself, once", async () => {
    mockedRead.mockResolvedValue({ slug: "acme", deviceKeyId: "id-1", publicKey: "pub", privateKey: "", hardware: true });
    mockedSignIn.mockResolvedValue({
      person: { firstName: "María", fullName: "María López" },
      session: { token: "s-2", idleMinutes: 30, expiresAt: "2026-12-07T20:00:00Z" },
    });
    await render(<PasskeyLogin />);

    await fireEvent.press(await screen.findByText(BUTTON));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/(worker)");
    });
    expect(authenticateAsync).not.toHaveBeenCalled();
    expect(mockedSignIn).toHaveBeenCalledWith("acme", "id-1", "Confirme que es usted");
  });

  it("does not sign anything when identity is not confirmed", async () => {
    mockedAuthenticate.mockResolvedValue({ success: false, error: "authentication_failed" });
    await render(<PasskeyLogin />);

    await fireEvent.press(await screen.findByText(BUTTON));

    expect(await screen.findByText("No pudimos confirmar su identidad.")).toBeTruthy();
    expect(mockedSignIn).not.toHaveBeenCalled();
  });

  it("shows a loading state", async () => {
    mockedSignIn.mockReturnValue(new Promise(() => undefined));
    await render(<PasskeyLogin />);

    await fireEvent.press(await screen.findByText(BUTTON));

    expect(screen.getByRole("button", { name: "Un momento…" })).toBeDisabled();
  });

  it("shows the error for the API code", async () => {
    mockedSignIn.mockRejectedValue(new ApiError("too_many_requests", 429));
    await render(<PasskeyLogin />);

    await fireEvent.press(await screen.findByText(BUTTON));

    expect(await screen.findByText("Espere un momento.")).toBeTruthy();
  });

  it("forgets an unusable key and offers the invitation screen", async () => {
    mockedSignIn.mockRejectedValue(new ApiError("key_unusable", 401));
    await render(<PasskeyLogin />);

    await fireEvent.press(await screen.findByText(BUTTON));
    await fireEvent.press(await screen.findByText("Abrir mi invitación"));

    expect(forgetDevice).toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith("/link-entry");
  });

  it("after a session ended with the app open, says so and asks for the key at once", async () => {
    useSession.setState({ expired: true });
    mockedSignIn.mockResolvedValue({
      person: { firstName: "María", fullName: "María López" },
      session: { token: "s-3", idleMinutes: 30, expiresAt: "2026-12-07T20:00:00Z" },
    });
    await render(<PasskeyLogin />);

    expect(await screen.findByText("Su sesión terminó tras un rato sin uso. Confirme que es usted para seguir.")).toBeTruthy();
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/(worker)");
    });
    expect(authenticateAsync).toHaveBeenCalledTimes(1);
  });

  it("asks only once: a cancel leaves the button, not the prompt again", async () => {
    useSession.setState({ expired: true });
    mockedAuthenticate.mockResolvedValue({ success: false, error: "user_cancel" });
    await render(<PasskeyLogin />);

    // Cancelling is the person's choice, not an error: the button waits, with nothing in red.
    expect(await screen.findByText(BUTTON)).toBeTruthy();
    expect(useSession.getState().expired).toBe(false);
    expect(authenticateAsync).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("No pudimos confirmar su identidad.")).toBeNull();
  });

  it("says nothing when the person cancels the face or the finger the hardware key asked for", async () => {
    mockedRead.mockResolvedValue({ slug: "acme", deviceKeyId: "id-1", publicKey: "pub", privateKey: "", hardware: true });
    mockedSignIn.mockRejectedValue(new ApiError("cancelled", 0));
    await render(<PasskeyLogin />);
    await fireEvent.press(await screen.findByText(BUTTON));

    expect(screen.queryByText(/No se confirmó/)).toBeNull();
    expect(screen.getByText(BUTTON)).toBeTruthy();
  });

  it("waits for the person on an ordinary opening", async () => {
    await render(<PasskeyLogin />);

    expect(await screen.findByText(BUTTON)).toBeTruthy();
    expect(authenticateAsync).not.toHaveBeenCalled();
    expect(mockedSignIn).not.toHaveBeenCalled();
  });
});
