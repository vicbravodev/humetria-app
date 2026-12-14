import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { StyleSheet } from "react-native";

import DataScreen from "../../../components/onboarding/data-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { useFlash } from "../../../lib/flash";
import { fetchOnboarding, saveData } from "../../../lib/onboarding";
import { ONBOARDING } from "../../support/onboarding";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn() } }));
jest.mock("../../../lib/onboarding", () => ({
  ...jest.requireActual<typeof import("../../../lib/onboarding")>("../../../lib/onboarding"),
  fetchOnboarding: jest.fn(),
  saveData: jest.fn(),
}));

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };

async function renderData() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <DataScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useFlash.setState({ message: null });
  useSession.setState({ session: SESSION });
  jest.mocked(fetchOnboarding).mockResolvedValue(ONBOARDING);
  jest.mocked(saveData).mockResolvedValue({ kind: "saved" });
});

describe("Sus datos", () => {
  it("starts from what the file has and says what the CURP says of the sex", async () => {
    await renderData();

    expect(await screen.findByDisplayValue("CARX920314MQTHSM09")).toBeTruthy();
    expect(screen.getByText("Su CURP dice que su sexo es mujer.")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Sí, es correcto" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole("radio", { name: "Soltero(a)" }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it("saves what the person wrote and goes back", async () => {
    await renderData();
    await fireEvent.changeText(await screen.findByLabelText("RFC con homoclave"), "carx920314ab1");
    await fireEvent.changeText(screen.getByLabelText("Número de seguridad social (NSS)"), "12345678901");
    await fireEvent.press(screen.getByRole("button", { name: "Agregar otra persona" }));
    await fireEvent.changeText(screen.getByLabelText("Nombre de la persona 1"), "Ana Chávez");
    await fireEvent.changeText(screen.getByLabelText("Parentesco de la persona 1"), "Madre");
    await fireEvent.changeText(screen.getByLabelText("Porcentaje de la persona 1"), "100");

    expect(screen.getByText("Suman 100 %")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));

    expect(saveData).toHaveBeenCalledWith(
      SESSION,
      {
        curp: "CARX920314MQTHSM09",
        rfc: "CARX920314AB1",
        nss: "12345678901",
        gender_confirmed: "yes",
        marital_status: "single",
        nationality: "Mexicana",
        address: "Av. Universidad 214",
        beneficiaries: [{ name: "Ana Chávez", relationship: "Madre", percent: 100 }],
      },
      expect.any(Function),
    );
    expect(useFlash.getState().message).toEqual({ title: "Datos guardados", body: "Recursos Humanos los usa para su contrato." });
    expect(router.back).toHaveBeenCalled();
  });

  // Round of Dec 11: on iPhone the Sheet is the card's color, so a box of the card's color is drawn by its outline alone.
  it("outlines the CURP box and each beneficiary on iPhone, where they sit on a sheet of their own color", async () => {
    await renderData();
    await screen.findByText("Su CURP dice que su sexo es mujer.");
    await fireEvent.press(screen.getByRole("button", { name: "Agregar otra persona" }));

    for (const id of ["curp-gender", "beneficiary-1"]) {
      expect(StyleSheet.flatten(screen.getByTestId(id).props.style)).toMatchObject({ borderWidth: 1 });
    }
  });

  it("takes a beneficiary off", async () => {
    await renderData();
    await fireEvent.press(await screen.findByRole("button", { name: "Agregar otra persona" }));
    await fireEvent.changeText(screen.getByLabelText("Nombre de la persona 1"), "Ana Chávez");
    await fireEvent.press(screen.getByRole("button", { name: "Quitar a Ana Chávez" }));

    expect(screen.queryByLabelText("Nombre de la persona 1")).toBeNull();
  });

  it("asks about the sex only once the CURP is whole", async () => {
    await renderData();
    await fireEvent.changeText(await screen.findByLabelText("CURP"), "CARX9203");

    expect(screen.queryByText(/Su CURP dice/)).toBeNull();
  });

  it("shows each refusal by its field", async () => {
    jest.mocked(saveData).mockResolvedValue({ kind: "refused", fields: { curp: "Esta CURP ya está registrada en su empresa", "beneficiaries.0.percent": "Los porcentajes deben sumar 100." } });
    await renderData();
    await fireEvent.press(await screen.findByRole("button", { name: "Agregar otra persona" }));
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));

    expect(await screen.findByText("Esta CURP ya está registrada en su empresa")).toBeTruthy();
    expect(screen.getByText("Los porcentajes deben sumar 100.")).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
  });

  it("says when it could not be saved", async () => {
    jest.mocked(saveData).mockRejectedValue(new ApiError("network_error", 0));
    await renderData();
    await fireEvent.press(await screen.findByRole("button", { name: "Guardar" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
  });
});
