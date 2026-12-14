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

  it("shows the progress of the file and each step with its state in words", async () => {
    await renderOnboarding();

    expect(await screen.findByText("1 de 3 listos. Recursos Humanos revisa cada documento.")).toBeTruthy();
    expect(screen.getByText("Datos personales")).toBeTruthy();
    expect(screen.getByText("Faltan 2 datos")).toBeTruthy();
    expect(screen.getByText("Aprobado por RH")).toBeTruthy();
    expect(screen.getByText("Rechazado: no se lee. La foto salió borrosa.")).toBeTruthy();
    expect(screen.getByText("Opcional: falta subirlo")).toBeTruthy();
    expect(screen.getByText("En revisión de RH")).toBeTruthy();
    expect(screen.getByText("Por firmar")).toBeTruthy();
  });

  it("opens a document to hand it in, only when RH still needs it", async () => {
    await renderOnboarding();
    await fireEvent.press(await screen.findByRole("button", { name: "Comprobante de domicilio, Rechazado: no se lee. La foto salió borrosa." }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/onboarding/document", params: { id: "d-2" } });
    expect(screen.queryByRole("button", { name: /^Identificación oficial/ })).toBeNull();
    expect(screen.getByText("Identificación oficial")).toBeTruthy();
  });

  it("opens the data", async () => {
    await renderOnboarding();
    await fireEvent.press(await screen.findByRole("button", { name: "Datos personales, Faltan 2 datos" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/onboarding/data" });
  });

  it("opens the contract to sign that it was received", async () => {
    await renderOnboarding();
    await fireEvent.press(await screen.findByRole("button", { name: "Contrato, Por firmar" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/onboarding/contract" });
  });

  it("puts the first thing to do at the bottom, within reach", async () => {
    await renderOnboarding();
    await fireEvent.press(await screen.findByRole("button", { name: "Completar mis datos" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/onboarding/data" });
  });

  it("says the contract was acknowledged", async () => {
    jest.mocked(fetchOnboarding).mockResolvedValue({ ...ONBOARDING, contractSheet: { printable: true, kind: "indefinite", acknowledged: true, sign: null } });
    await renderOnboarding();

    expect(await screen.findByText("Firmado")).toBeTruthy();
  });

  it("opens the file without a first day and says RH still has to set it, not an error", async () => {
    jest.mocked(fetchOnboarding).mockResolvedValue({ ...ONBOARDING, startsOn: null });
    await renderOnboarding();

    expect(await screen.findByText("Fecha de ingreso")).toBeTruthy();
    expect(screen.getByText("Falta que Recursos Humanos la registre")).toBeTruthy();
    expect(screen.queryByText(/Algo salió mal/)).toBeNull();
    expect(screen.getByRole("button", { name: "Completar mis datos" })).toBeTruthy();
  });

  it("leaves out the contract where the person has none", async () => {
    jest.mocked(fetchOnboarding).mockResolvedValue({ ...ONBOARDING, contractSheet: null });
    await renderOnboarding();

    await screen.findByText("Datos personales");
    expect(screen.queryByText("Contrato")).toBeNull();
  });
});
