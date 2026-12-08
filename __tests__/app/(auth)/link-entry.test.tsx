import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import LinkEntry from "../../../app/(auth)/link-entry";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { previewInvitation, registerDevice } from "../../../lib/auth";

const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockParams: { token?: string; code?: string } = {};

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../../lib/auth");

const mockedPreview = jest.mocked(previewInvitation);
const mockedRegister = jest.mocked(registerDevice);

const company = { slug: "acme", name: "Constructora Acme", logo: null };
const preview = { company, person: { firstName: "Ximena" }, center: "Oficinas Querétaro", challenge: "chal", challengeExpiresAt: "2026-12-07T18:00:00Z", token: "abc123" };
const registration = {
  company,
  person: { firstName: "María", fullName: "María López" },
  deviceKeyId: "id-1",
  session: { token: "s-1", idleMinutes: 30, expiresAt: "2026-12-07T20:00:00Z" },
};

async function typeCode(value: string) {
  await fireEvent.changeText(screen.getByLabelText("Código o enlace de invitación"), value);
  await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
}

async function activate() {
  await fireEvent.press(await screen.findByRole("button", { name: "Empezar" }));
  await fireEvent.press(screen.getByRole("button", { name: "Activar mi llave" }));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  useSession.setState({ session: null });
});

describe("LinkEntry: the code", () => {
  it("asks for the code that RH gave, which serves once", async () => {
    await render(<LinkEntry />);

    expect(screen.getByRole("header", { name: "Su código" })).toBeTruthy();
    expect(screen.getByText("Se lo dio Recursos Humanos. Son 8 letras y números.")).toBeTruthy();
    expect(screen.getByText("Sirve una sola vez.")).toBeTruthy();
  });

  it("puts each letter in its box, in capitals, and waits for the eight", async () => {
    await render(<LinkEntry />);

    await fireEvent.changeText(screen.getByLabelText("Código o enlace de invitación"), "k7q4mp2");

    expect(screen.getAllByTestId("code-box").map((box) => String(box.props.children ?? ""))).toEqual(["K", "7", "Q", "4", "M", "P", "2", ""]);
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled();
  });

  it("goes back to the welcome", async () => {
    await render(<LinkEntry />);

    await fireEvent.press(screen.getByRole("button", { name: "Atrás" }));

    expect(mockBack).toHaveBeenCalled();
  });

  it("previews a code as a code", async () => {
    mockedPreview.mockResolvedValue({ ...preview, token: "from-code" });
    await render(<LinkEntry />);

    await typeCode("k7q4-mp2x");

    expect(mockedPreview).toHaveBeenCalledWith({ code: "k7q4-mp2x" });
  });

  it("takes a pasted link too", async () => {
    mockedPreview.mockResolvedValue(preview);
    await render(<LinkEntry />);

    await typeCode("https://humetria.mx/invitacion/abc123");

    expect(mockedPreview).toHaveBeenCalledWith({ token: "abc123" });
  });

  it("shows a loading state while previewing", async () => {
    mockedPreview.mockReturnValue(new Promise(() => undefined));
    await render(<LinkEntry />);

    await typeCode("K7Q4MP2X");

    expect(screen.getByRole("button", { name: "Un momento…" })).toBeDisabled();
  });

  it("explains an unusable invitation", async () => {
    mockedPreview.mockRejectedValue(new ApiError("invitation_unusable", 410));
    await render(<LinkEntry />);

    await typeCode("K7Q4MP2X");

    expect(await screen.findByText("Esta invitación ya no sirve.")).toBeTruthy();
  });
});

describe("LinkEntry: the three steps", () => {
  it("tells what the company uses Humetría for, the three steps and the promise of privacy", async () => {
    mockedPreview.mockResolvedValue(preview);
    await render(<LinkEntry />);

    await typeCode("K7Q4MP2X");

    expect(await screen.findByRole("header", { name: "Le damos la bienvenida, Ximena" })).toBeTruthy();
    expect(screen.getByText("Constructora Acme usa Humetría para registrar su jornada. Son tres pasos y toman un par de minutos.")).toBeTruthy();
    expect(screen.getByText("Cree su llave")).toBeTruthy();
    expect(screen.getByText("Firme su acuerdo")).toBeTruthy();
    expect(screen.getByText("Marque su primera entrada")).toBeTruthy();
    expect(screen.getByText("Su rostro y su huella nunca salen del teléfono.")).toBeTruthy();
  });

  it("shows the company logo when there is one", async () => {
    mockedPreview.mockResolvedValue({ ...preview, company: { ...company, logo: { url: "https://cdn.test/logo.png", width: 120, height: 32 } } });
    await render(<LinkEntry />);

    await typeCode("K7Q4MP2X");

    expect(await screen.findByLabelText("Logotipo de Constructora Acme")).toBeTruthy();
  });

  it("opens the invitation of a link that opened the app, without asking anything", async () => {
    mockParams = { token: "from-link" };
    mockedPreview.mockResolvedValue({ ...preview, token: "from-link" });
    await render(<LinkEntry />);

    expect(await screen.findByRole("button", { name: "Empezar" })).toBeTruthy();
    expect(mockedPreview).toHaveBeenCalledWith({ token: "from-link" });
    expect(mockedPreview).toHaveBeenCalledTimes(1);
  });

  it("opens the code of a scanned invitation", async () => {
    mockParams = { code: "K7Q4MP2X" };
    mockedPreview.mockResolvedValue(preview);
    await render(<LinkEntry />);

    expect(await screen.findByRole("button", { name: "Empezar" })).toBeTruthy();
    expect(mockedPreview).toHaveBeenCalledWith({ code: "K7Q4MP2X" });
  });
});

describe("LinkEntry: the key", () => {
  it("names only the company where the person has no center in use", async () => {
    mockedPreview.mockResolvedValue({ ...preview, center: null });
    await render(<LinkEntry />);

    await typeCode("K7Q4MP2X");
    await fireEvent.press(await screen.findByRole("button", { name: "Empezar" }));

    expect(screen.getByText("Constructora Acme")).toBeTruthy();
  });

  it("says the phone will be the key, and that only one phone is active", async () => {
    mockedPreview.mockResolvedValue(preview);
    await render(<LinkEntry />);

    await typeCode("K7Q4MP2X");
    await fireEvent.press(await screen.findByRole("button", { name: "Empezar" }));

    expect(screen.getByRole("header", { name: "Hola, Ximena" })).toBeTruthy();
    expect(screen.getByText("Constructora Acme · Oficinas Querétaro")).toBeTruthy();
    expect(screen.getByText("Este teléfono será su llave")).toBeTruthy();
    expect(screen.getByText(/Humetría no ve ni guarda esos datos/)).toBeTruthy();
    expect(screen.getByText(/Solo puede haber un teléfono activo/)).toBeTruthy();
  });

  it("registers the phone with the token the code brought, saves the session and goes to the portal", async () => {
    mockedPreview.mockResolvedValue({ ...preview, token: "from-code" });
    mockedRegister.mockResolvedValue(registration);
    await render(<LinkEntry />);

    await typeCode("K7Q4MP2X");
    await activate();

    expect(mockedRegister).toHaveBeenCalledWith("from-code", "chal");
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/(worker)");
    });
    expect(useSession.getState().session).toEqual({ slug: "acme", name: "María López", token: "s-1" });
  });

  it("keeps the key after a network error so the same attempt can be retried", async () => {
    mockedPreview.mockResolvedValue(preview);
    mockedRegister.mockRejectedValue(new ApiError("network_error", 0));
    await render(<LinkEntry />);

    await typeCode("K7Q4MP2X");
    await activate();

    expect(await screen.findByText("Revise su conexión e intente de nuevo.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Activar mi llave" })).toBeTruthy();
  });

  it("starts over after a 422 so a fresh challenge is requested", async () => {
    mockedPreview.mockResolvedValue(preview);
    mockedRegister.mockRejectedValue(new ApiError("challenge_expired", 422));
    await render(<LinkEntry />);

    await typeCode("K7Q4MP2X");
    await activate();

    expect(await screen.findByText("Intente de nuevo.")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Su código" })).toBeTruthy();
  });
});
