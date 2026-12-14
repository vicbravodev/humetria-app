import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { getDocumentAsync } from "expo-document-picker";
import { launchImageLibraryAsync } from "expo-image-picker";
import { router } from "expo-router";

import DocumentScreen from "../../../components/onboarding/document-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { useFlash } from "../../../lib/flash";
import { fetchOnboarding, uploadDocument } from "../../../lib/onboarding";
import { ONBOARDING } from "../../support/onboarding";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Automatic: "automatic", Compatible: "compatible", Current: "current" },
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-router", () => ({ router: { back: jest.fn() }, useLocalSearchParams: () => ({ id: "d-2" }) }));
jest.mock("../../../lib/onboarding", () => ({
  ...jest.requireActual<typeof import("../../../lib/onboarding")>("../../../lib/onboarding"),
  fetchOnboarding: jest.fn(),
  uploadDocument: jest.fn(),
}));
jest.mock("../../../components/camera/document-camera", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    DocumentCamera: ({ reason, onTaken }: { reason: string; onTaken: (uri: string) => void }) => (
      <Pressable accessibilityRole="button" accessibilityHint={reason} onPress={() => {
        onTaken("file:///cache/photo-1.jpg");
      }}>
        <Text>Disparar</Text>
      </Pressable>
    ),
  };
});

async function renderDocument() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <DocumentScreen />
    </QueryClientProvider>,
  );
}

async function photograph() {
  await fireEvent.press(await screen.findByRole("button", { name: "Tomar foto" }));
  await fireEvent.press(screen.getByText("Disparar"));
}

beforeEach(() => {
  jest.clearAllMocks();
  useFlash.setState({ message: null });
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(fetchOnboarding).mockResolvedValue(ONBOARDING);
  jest.mocked(uploadDocument).mockResolvedValue({ kind: "saved" });
});

describe("Entregar un documento", () => {
  it("shows what RH said of the rejected document", async () => {
    await renderDocument();

    expect(await screen.findByText("Comprobante de domicilio")).toBeTruthy();
    expect(screen.getByText("Lo que dijo Recursos Humanos")).toBeTruthy();
    expect(screen.getByText("No se lee. La foto salió borrosa.")).toBeTruthy();
  });

  it("takes the photo, shows it and sends it", async () => {
    await renderDocument();
    await photograph();

    expect(screen.getByLabelText("La foto que tomó")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));

    expect(uploadDocument).toHaveBeenCalledWith(
      { slug: "alba", name: "Ximena Chávez", token: "s-1" },
      "d-2",
      { uri: "file:///cache/photo-1.jpg", name: "comprobante-de-domicilio.jpg" },
      expect.any(Function),
    );
    expect(useFlash.getState().message).toEqual({ title: "Documento enviado", body: "Recursos Humanos lo revisa; le avisamos." });
    expect(router.back).toHaveBeenCalled();
  });

  it("takes a photo the person already has in Fotos", async () => {
    jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///photos/recibo.jpg", width: 900, height: 1200 }] });
    await renderDocument();
    await fireEvent.press(await screen.findByRole("button", { name: "Elegir de Fotos" }));

    // iOS hands HEIC from Fotos unless asked for the compatible copy: the server takes JPG or PNG only.
    expect(launchImageLibraryAsync).toHaveBeenCalledWith({ mediaTypes: ["images"], quality: 0.7, preferredAssetRepresentationMode: "compatible" });
    expect(screen.getByLabelText("La foto que tomó")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
    expect(uploadDocument).toHaveBeenCalledWith(expect.anything(), "d-2", { uri: "file:///photos/recibo.jpg", name: "comprobante-de-domicilio.jpg" }, expect.any(Function));
  });

  it("stays as it was when the person closes Fotos without choosing", async () => {
    jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
    await renderDocument();
    await fireEvent.press(await screen.findByRole("button", { name: "Elegir de Fotos" }));

    expect(screen.queryByLabelText("La foto que tomó")).toBeNull();
    expect(screen.getByRole("button", { name: "Tomar foto" })).toBeTruthy();
  });

  it("opens the camera saying it is for a document of the file", async () => {
    await renderDocument();
    await fireEvent.press(await screen.findByRole("button", { name: "Tomar foto" }));

    expect(screen.getByRole("button", { name: "Disparar" }).props.accessibilityHint).toBe("Para fotografiar su documento. Solo usa la cámara mientras toma la foto.");
  });

  it("lets the person take another photo before sending", async () => {
    await renderDocument();
    await photograph();
    await fireEvent.press(screen.getByRole("button", { name: "Tomar otra" }));

    expect(screen.getByText("Disparar")).toBeTruthy();
  });

  it("says why the file was refused", async () => {
    jest.mocked(uploadDocument).mockResolvedValue({ kind: "refused", fields: { file: "El archivo pesa más de 10 MB." } });
    await renderDocument();
    await photograph();
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText("El archivo pesa más de 10 MB.")).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
  });

  it("says when it could not be sent", async () => {
    jest.mocked(uploadDocument).mockRejectedValue(new ApiError("network_error", 0));
    await renderDocument();
    await photograph();
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("sends a PDF the person already has in Files, named for the document", async () => {
    jest.mocked(getDocumentAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///cache/recibo.pdf", name: "recibo.pdf", size: 120_000, mimeType: "application/pdf", lastModified: 0 }] });
    await renderDocument();
    expect(await screen.findByText("Tome una foto de la hoja completa, sin reflejos y con buena luz, o elija una foto o un PDF que ya tenga. Solo se envía cuando usted lo decide.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Elegir archivo (PDF)" }));

    expect(screen.getByLabelText("El PDF que eligió")).toBeTruthy();
    expect(screen.getByText("recibo.pdf")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
    expect(uploadDocument).toHaveBeenCalledWith(expect.anything(), "d-2", { uri: "file:///cache/recibo.pdf", name: "comprobante-de-domicilio.pdf" }, expect.any(Function));
  });

  it("opens Files again to choose another PDF before sending", async () => {
    jest.mocked(getDocumentAsync)
      .mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///cache/recibo.pdf", name: "recibo.pdf", size: 120_000, mimeType: "application/pdf", lastModified: 0 }] })
      .mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///cache/otro.pdf", name: "otro.pdf", size: 90_000, mimeType: "application/pdf", lastModified: 0 }] });
    await renderDocument();
    await fireEvent.press(await screen.findByRole("button", { name: "Elegir archivo (PDF)" }));
    await fireEvent.press(screen.getByRole("button", { name: "Elegir otro" }));

    expect(await screen.findByText("otro.pdf")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
    expect(uploadDocument).toHaveBeenCalledWith(expect.anything(), "d-2", { uri: "file:///cache/otro.pdf", name: "comprobante-de-domicilio.pdf" }, expect.any(Function));
  });

  it("says which files it takes when the person picks the XML of an invoice", async () => {
    jest.mocked(getDocumentAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///cache/factura.xml", name: "factura.xml", size: 4_000, mimeType: "text/xml", lastModified: 0 }] });
    await renderDocument();
    await fireEvent.press(await screen.findByRole("button", { name: "Elegir archivo (PDF)" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Elija un PDF o una foto JPG o PNG.");
    expect(screen.getByRole("button", { name: "Tomar foto" })).toBeTruthy();
  });

  it("says which files it takes when the person picks a file of another kind", async () => {
    jest.mocked(getDocumentAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///cache/acta.docx", name: "acta.docx", size: 4_000, mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", lastModified: 0 }] });
    await renderDocument();
    await fireEvent.press(await screen.findByRole("button", { name: "Elegir archivo (PDF)" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Elija un PDF o una foto JPG o PNG.");
  });

  it("stays as it was when the person closes Files without choosing", async () => {
    jest.mocked(getDocumentAsync).mockResolvedValue({ canceled: true, assets: null });
    await renderDocument();
    await fireEvent.press(await screen.findByRole("button", { name: "Elegir archivo (PDF)" }));

    expect(screen.queryByLabelText("El PDF que eligió")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Tomar foto" })).toBeTruthy();
  });
});
