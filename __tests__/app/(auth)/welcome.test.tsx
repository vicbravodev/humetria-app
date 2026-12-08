import { fireEvent, render, screen } from "@testing-library/react-native";

import Welcome from "../../../app/(auth)/welcome";
import { colors } from "../../../lib/tokens";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
}));

beforeEach(() => {
  mockPush.mockClear();
});

describe("Welcome", () => {
  it("shows the Humetría wordmark in jade on the background color", async () => {
    await render(<Welcome />);

    expect(screen.getByText("Humetría")).toHaveStyle({ color: colors.light.primary });
    expect(screen.getByTestId("welcome-screen")).toHaveStyle({
      backgroundColor: colors.light.background,
    });
  });

  it("shows both sign-in actions", async () => {
    await render(<Welcome />);

    expect(screen.getByText("Tengo un código de invitación")).toBeTruthy();
    expect(screen.getByText("Usar Face ID o huella digital")).toBeTruthy();
  });

  it("navigates to link entry", async () => {
    await render(<Welcome />);

    await fireEvent.press(screen.getByText("Tengo un código de invitación"));

    expect(mockPush).toHaveBeenCalledWith("/link-entry");
  });

  it("navigates to passkey login", async () => {
    await render(<Welcome />);

    await fireEvent.press(screen.getByText("Usar Face ID o huella digital"));

    expect(mockPush).toHaveBeenCalledWith("/passkey-login");
  });
});
