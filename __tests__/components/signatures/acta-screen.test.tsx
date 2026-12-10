import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";

import ActaScreen from "../../../components/signatures/acta-screen";
import { useSession } from "../../../hooks/use-session";
import { openActa } from "../../../lib/actas";
import { ApiError } from "../../../lib/api";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: () => ({
    id: "a-1",
    title: "Acuerdo para marcar",
    folio: "ACT-2026-7F3K92QD",
    signedAt: "2026-12-07T15:01:00Z",
    method: "app_key",
    traced: "1",
    verificationCode: "K7Q2-M9XD",
  }),
}));
jest.mock("../../../lib/actas", () => ({ openActa: jest.fn(() => Promise.resolve()) }));

const SESSION = { slug: "alba", name: "Ximena", token: "s-1" };

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: SESSION });
});

describe("Acta", () => {
  it("shows a view of the acta, when and how it was signed, and its verification code", async () => {
    await render(<ActaScreen />);

    expect(screen.getByRole("header", { name: "Acuerdo para marcar" })).toBeTruthy();
    expect(screen.getByRole("image", { name: "Vista previa del acta ACT-2026-7F3K92QD: Acuerdo para marcar, firmada por Ximena el 7 dic 2026 · 9:01, trazo y su llave" })).toBeTruthy();
    expect(screen.getByText("Acta de firma electrónica", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("7 dic 2026 · 9:01")).toBeTruthy();
    expect(screen.getByText("Trazo y su llave")).toBeTruthy();
    expect(screen.getByText("K7Q2-M9XD")).toBeTruthy();
    expect(screen.getByText("Cualquiera comprueba el acta con el QR impreso o con este código.")).toBeTruthy();
  });

  it("says where the PDF is kept as each phone calls it", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const ios = await render(<ActaScreen />);
    expect(screen.getByText("Guárdela en Archivos o compártala.")).toBeTruthy();
    await ios.unmount();

    jest.replaceProperty(Platform, "OS", "android");
    await render(<ActaScreen />);
    expect(screen.getByText("Guárdela en su teléfono o compártala.")).toBeTruthy();
  });

  it("opens the acta as a PDF to save or share", async () => {
    await render(<ActaScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Ver el acta" }));

    expect(openActa).toHaveBeenCalledWith(SESSION, { id: "a-1", folio: "ACT-2026-7F3K92QD" }, expect.any(Function));
  });

  it("says it is preparing the acta while the PDF is made, and lets it be opened again after", async () => {
    let finish = () => {};
    jest.mocked(openActa).mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    await render(<ActaScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Ver el acta" }));

    expect(screen.getByRole("button", { name: "Preparando el acta…" }).props.accessibilityState).toMatchObject({ disabled: true });
    await act(() => { finish(); });
    expect(screen.getByRole("button", { name: "Ver el acta" })).toBeTruthy();
  });

  it("says why the acta did not open", async () => {
    jest.mocked(openActa).mockRejectedValueOnce(new ApiError("network_error", 0));
    await render(<ActaScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Ver el acta" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});
