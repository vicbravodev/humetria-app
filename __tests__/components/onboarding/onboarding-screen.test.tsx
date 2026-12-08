import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import OnboardingScreen from "../../../components/onboarding/onboarding-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { fetchOnboarding } from "../../../lib/onboarding";
import { ONBOARDING } from "../../support/onboarding";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("../../../lib/onboarding", () => ({
  ...jest.requireActual<typeof import("../../../lib/onboarding")>("../../../lib/onboarding"),
  fetchOnboarding: jest.fn(),
}));


async function renderOnboarding() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <OnboardingScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(fetchOnboarding).mockResolvedValue(ONBOARDING);
});

describe("Mi ingreso", () => {
  it("says calmly that there is no file in course, with the way back, instead of an error", async () => {
    jest.mocked(fetchOnboarding).mockRejectedValue(new ApiError("not_found", 404));
    await renderOnboarding();

    expect(await screen.findByText("No tiene un ingreso en curso")).toBeTruthy();
    expect(screen.queryByText(/Algo salió mal/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Regresar" }));

    expect(router.back).toHaveBeenCalled();
  });

  it("offers the way back too when it fails for another reason", async () => {
    jest.mocked(fetchOnboarding).mockRejectedValue(new ApiError("server_error", 500));
    await renderOnboarding();

    await fireEvent.press(await screen.findByRole("button", { name: "Regresar" }));

    expect(router.back).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });

  it("shows the progress of the file and each document with its state", async () => {
    await renderOnboarding();

    expect(await screen.findByText("1 de 3 listos")).toBeTruthy();
    expect(screen.getByText("Aprobado")).toBeTruthy();
    expect(screen.getByText("Rechazado")).toBeTruthy();
    expect(screen.getByText("No se lee. La foto salió borrosa.")).toBeTruthy();
    expect(screen.getByText("Falta")).toBeTruthy();
    expect(screen.getByText("Opcional")).toBeTruthy();
    expect(screen.getByText("En revisión")).toBeTruthy();
  });

  it("opens a document to hand it in, only when RH still needs it", async () => {
    await renderOnboarding();
    await fireEvent.press(await screen.findByRole("button", { name: "Comprobante de domicilio, Rechazado" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/onboarding/document", params: { id: "d-2" } });
    expect(screen.queryByRole("button", { name: "Identificación oficial, Aprobado" })).toBeNull();
  });

  it("says how many data are missing and opens them", async () => {
    await renderOnboarding();

    expect(await screen.findByText("Faltan 2")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Sus datos, Faltan 2" }));
    expect(router.push).toHaveBeenCalledWith("/onboarding/data");
  });

  it("opens the contract to sign that it was received", async () => {
    await renderOnboarding();
    await fireEvent.press(await screen.findByRole("button", { name: "Su contrato, Por firmar" }));

    expect(router.push).toHaveBeenCalledWith("/onboarding/contract");
  });

  it("says the contract was acknowledged", async () => {
    jest.mocked(fetchOnboarding).mockResolvedValue({ ...ONBOARDING, contractSheet: { printable: true, kind: "indefinite", acknowledged: true, sign: null } });
    await renderOnboarding();

    expect(await screen.findByText("Firmado")).toBeTruthy();
  });

  it("leaves out the contract while RH prepares it", async () => {
    jest.mocked(fetchOnboarding).mockResolvedValue({ ...ONBOARDING, contractSheet: null });
    await renderOnboarding();

    await screen.findByText("1 de 3 listos");
    expect(screen.queryByText("Su contrato")).toBeNull();
  });
});
