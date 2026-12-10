import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Welcome from "../../../app/(auth)/welcome";
import { readDevice } from "../../../lib/auth";

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../../lib/auth");

const mockedRead = jest.mocked(readDevice);

beforeEach(() => {
  jest.clearAllMocks();
  mockedRead.mockResolvedValue(null);
});

describe("Welcome", () => {
  it("shows a badge in blank, what the app will be, and what is needed first", async () => {
    await render(<Welcome />);

    expect(screen.getByRole("image", { name: "Gafete en blanco" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Su gafete de trabajo, en su teléfono" })).toBeTruthy();
    expect(screen.getByText("Marque su asistencia, vea su semana y firme sus documentos. Lo primero: la invitación que le dio Recursos Humanos.")).toBeTruthy();
  });

  it("scans the invitation as the main step", async () => {
    await render(<Welcome />);

    await fireEvent.press(screen.getByRole("button", { name: "Escanear mi invitación" }));

    expect(mockPush).toHaveBeenCalledWith("/scan-invitation");
  });

  it("takes the code of 8 letters as the other way", async () => {
    await render(<Welcome />);

    await fireEvent.press(screen.getByRole("button", { name: "Tengo un código de 8 letras" }));

    expect(mockPush).toHaveBeenCalledWith("/link-entry");
  });

  it("tells that the link of WhatsApp or the mail opens here", async () => {
    await render(<Welcome />);

    expect(screen.getByText("¿Le llegó un enlace por WhatsApp o correo? Tóquelo y se abre aquí.")).toBeTruthy();
  });

  it("goes straight to the key when this phone is already registered", async () => {
    mockedRead.mockResolvedValue({ slug: "acme", deviceKeyId: "id-1", publicKey: "pub", privateKey: "priv" });
    await render(<Welcome />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/passkey-login");
    });
  });
});
