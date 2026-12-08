import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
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
jest.mock("expo-router", () => ({ router: { back: jest.fn() }, useLocalSearchParams: () => ({ id: "d-2" }) }));
jest.mock("../../../lib/onboarding", () => ({
  ...jest.requireActual<typeof import("../../../lib/onboarding")>("../../../lib/onboarding"),
  fetchOnboarding: jest.fn(),
  uploadDocument: jest.fn(),
}));
jest.mock("../../../components/onboarding/document-camera", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    DocumentCamera: ({ onTaken }: { onTaken: (uri: string) => void }) => (
      <Pressable accessibilityRole="button" onPress={() => {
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
});
