import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import LinkEntry from "../../../app/(auth)/link-entry";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { previewInvitation, registerDevice } from "../../../lib/auth";

const mockReplace = jest.fn();
let mockParams: { token?: string } = {};

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../../lib/auth");

const mockedPreview = jest.mocked(previewInvitation);
const mockedRegister = jest.mocked(registerDevice);

const company = { slug: "acme", name: "Constructora Acme", logo: null };
const preview = {
  company,
  challenge: "chal",
  challengeExpiresAt: "2026-12-07T18:00:00Z",
  token: "abc123",
};
const registration = {
  company,
  person: { firstName: "María", fullName: "María López" },
  deviceKeyId: "id-1",
  session: { token: "s-1", idleMinutes: 30, expiresAt: "2026-12-07T20:00:00Z" },
};

async function previewToken(value: string) {
  await fireEvent.changeText(screen.getByLabelText("Código o enlace de invitación"), value);
  await fireEvent.press(screen.getByText("Continuar"));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  useSession.setState({ session: null });
});

describe("LinkEntry", () => {
  it("shows the field and a disabled button until something is typed", async () => {
    await render(<LinkEntry />);

    expect(screen.getByLabelText("Código o enlace de invitación")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled();
  });

  it("previews the token taken from a full link and shows the company", async () => {
    mockedPreview.mockResolvedValue(preview);
    await render(<LinkEntry />);

    await previewToken("https://humetria.mx/invitacion/abc123");

    expect(mockedPreview).toHaveBeenCalledWith({ token: "abc123" });
    expect(await screen.findByText("Constructora Acme")).toBeTruthy();
    expect(screen.getByText("Registrar este teléfono")).toBeTruthy();
  });

  it("asks for the code first, and takes a link too", async () => {
    await render(<LinkEntry />);

    expect(screen.getByText("Escriba el código de su invitación")).toBeTruthy();
    expect(screen.getByText(/También puede pegar el enlace/)).toBeTruthy();
  });

  it("previews a code as a code, and registers with the token it brings", async () => {
    mockedPreview.mockResolvedValue({ ...preview, token: "from-code" });
    mockedRegister.mockResolvedValue(registration);
    await render(<LinkEntry />);

    await previewToken("k7q4-mp2x");
    await fireEvent.press(await screen.findByText("Registrar este teléfono"));

    expect(mockedPreview).toHaveBeenCalledWith({ code: "k7q4-mp2x" });
    expect(mockedRegister).toHaveBeenCalledWith("from-code", "chal");
  });

  it("shows the company logo when there is one", async () => {
    mockedPreview.mockResolvedValue({
      ...preview,
      company: { ...company, logo: { url: "https://cdn.test/logo.png", width: 120, height: 32 } },
    });
    await render(<LinkEntry />);

    await previewToken("abc123");

    expect(await screen.findByLabelText("Logotipo de Constructora Acme")).toBeTruthy();
  });

  it("opens the invitation of a link that opened the app, without asking anything", async () => {
    mockParams = { token: "from-link" };
    mockedPreview.mockResolvedValue({ ...preview, token: "from-link" });
    await render(<LinkEntry />);

    expect(await screen.findByText("Registrar este teléfono")).toBeTruthy();
    expect(mockedPreview).toHaveBeenCalledWith({ token: "from-link" });
    expect(mockedPreview).toHaveBeenCalledTimes(1);
  });

  it("shows a loading state while previewing", async () => {
    mockedPreview.mockReturnValue(new Promise(() => undefined));
    await render(<LinkEntry />);

    await previewToken("abc123");

    expect(screen.getByRole("button", { name: "Un momento…" })).toBeDisabled();
  });

  it("explains an unusable invitation", async () => {
    mockedPreview.mockRejectedValue(new ApiError("invitation_unusable", 410));
    await render(<LinkEntry />);

    await previewToken("abc123");

    expect(await screen.findByText("Esta invitación ya no sirve.")).toBeTruthy();
  });

  it("registers the phone, saves the session and goes to the portal", async () => {
    mockedPreview.mockResolvedValue(preview);
    mockedRegister.mockResolvedValue(registration);
    await render(<LinkEntry />);

    await previewToken("abc123");
    await fireEvent.press(await screen.findByText("Registrar este teléfono"));

    expect(mockedRegister).toHaveBeenCalledWith("abc123", "chal");
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/(worker)");
    });
    expect(useSession.getState().session).toEqual({
      slug: "acme",
      name: "María López",
      token: "s-1",
    });
  });

  it("keeps the preview after a network error so the same attempt can be retried", async () => {
    mockedPreview.mockResolvedValue(preview);
    mockedRegister.mockRejectedValue(new ApiError("network_error", 0));
    await render(<LinkEntry />);

    await previewToken("abc123");
    await fireEvent.press(await screen.findByText("Registrar este teléfono"));

    expect(await screen.findByText("Revise su conexión e intente de nuevo.")).toBeTruthy();
    expect(screen.getByText("Registrar este teléfono")).toBeTruthy();
  });

  it("starts over after a 422 so a fresh challenge is requested", async () => {
    mockedPreview.mockResolvedValue(preview);
    mockedRegister.mockRejectedValue(new ApiError("challenge_expired", 422));
    await render(<LinkEntry />);

    await previewToken("abc123");
    await fireEvent.press(await screen.findByText("Registrar este teléfono"));

    expect(await screen.findByText("Intente de nuevo.")).toBeTruthy();
    expect(screen.getByText("Continuar")).toBeTruthy();
  });
});
