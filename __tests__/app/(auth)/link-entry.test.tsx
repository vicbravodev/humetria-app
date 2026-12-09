import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { notificationAsync } from "expo-haptics";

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
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
}));
jest.mock("expo-local-authentication", () => ({
  supportedAuthenticationTypesAsync: jest.fn(() => Promise.resolve([2])),
  isEnrolledAsync: jest.fn(() => Promise.resolve(true)),
  getEnrolledLevelAsync: jest.fn(() => Promise.resolve(3)),
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
}));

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

/** The eight letters complete: the app checks them at once, says whose invitation it is, and goes on. */
async function typeCode(value: string) {
  await fireEvent.changeText(screen.getByLabelText("Código o enlace de invitación"), value);
  await screen.findByText(/Código válido/);
  await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
}

async function activate() {
  await fireEvent.press(await screen.findByRole("button", { name: "Empezar" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Activar mi llave con Face ID" }));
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
    expect(screen.getByText("Se lo dio Recursos Humanos. Son 8 letras y números; sirve una sola vez.")).toBeTruthy();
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

  it("says the code is good and whose invitation it is, as soon as the eight are in", async () => {
    mockedPreview.mockResolvedValue(preview);
    await render(<LinkEntry />);

    await fireEvent.changeText(screen.getByLabelText("Código o enlace de invitación"), "K7Q4MP2X");

    expect(await screen.findByText("Código válido: es la invitación de Constructora Acme.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continuar" })).toBeEnabled();
  });

  it("shows a loading state while previewing", async () => {
    mockedPreview.mockReturnValue(new Promise(() => undefined));
    await render(<LinkEntry />);

    await fireEvent.changeText(screen.getByLabelText("Código o enlace de invitación"), "K7Q4MP2X");

    expect(screen.getByRole("button", { name: "Un momento…" })).toBeDisabled();
  });

  it("explains an unusable invitation", async () => {
    mockedPreview.mockRejectedValue(new ApiError("invitation_unusable", 410));
    await render(<LinkEntry />);

    await fireEvent.changeText(screen.getByLabelText("Código o enlace de invitación"), "K7Q4MP2X");

    expect(await screen.findByText("Esta invitación ya no sirve.")).toBeTruthy();
    // The boxes shake and the hand feels the error (canvas «Código o Face ID no reconocido»).
    expect(notificationAsync).toHaveBeenCalledWith("error");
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
  it("fills the badge with the company, the name and the center: the app is the company's now", async () => {
    mockedPreview.mockResolvedValue(preview);
    await render(<LinkEntry />);

    await typeCode("K7Q4MP2X");
    await fireEvent.press(await screen.findByRole("button", { name: "Empezar" }));

    expect(screen.getByRole("image", { name: "Gafete de Constructora Acme, Ximena" })).toBeTruthy();
    expect(await screen.findByText("Oficinas Querétaro")).toBeTruthy();
    // The badge takes the company's mark from blank, and the hand feels it (canvas «El gafete toma la marca»).
    expect(notificationAsync).toHaveBeenCalledWith("success");
    expect(screen.getByRole("header", { name: "Le damos la bienvenida, Ximena" })).toBeTruthy();
  });

  it("says the phone makes the key, unlocked with Face ID, and that only one phone is active", async () => {
    mockedPreview.mockResolvedValue(preview);
    await render(<LinkEntry />);

    await typeCode("K7Q4MP2X");
    await fireEvent.press(await screen.findByRole("button", { name: "Empezar" }));

    expect(await screen.findByText("Ahora su teléfono crea su llave: queda en el chip seguro y nunca sale de ahí. Con ella marca y firma; la desbloquea Face ID.")).toBeTruthy();
    expect(screen.getByText("Humetría no ve ni guarda su rostro ni su huella. Solo puede haber un teléfono activo por persona.")).toBeTruthy();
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
    expect(screen.getByRole("button", { name: "Activar mi llave con Face ID" })).toBeTruthy();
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
