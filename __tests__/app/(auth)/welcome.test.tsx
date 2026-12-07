import { fireEvent, render, screen } from "@testing-library/react-native";

import Welcome from "../../../app/(auth)/welcome";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
}));

beforeEach(() => {
  mockPush.mockClear();
});

describe("Welcome", () => {
  it("shows both sign-in actions", async () => {
    await render(<Welcome />);

    expect(screen.getByText("Ingresar con mi enlace")).toBeTruthy();
    expect(screen.getByText("Usar Face ID o huella digital")).toBeTruthy();
  });

  it("navigates to link entry", async () => {
    await render(<Welcome />);

    await fireEvent.press(screen.getByText("Ingresar con mi enlace"));

    expect(mockPush).toHaveBeenCalledWith("/link-entry");
  });

  it("navigates to passkey login", async () => {
    await render(<Welcome />);

    await fireEvent.press(screen.getByText("Usar Face ID o huella digital"));

    expect(mockPush).toHaveBeenCalledWith("/passkey-login");
  });
});
