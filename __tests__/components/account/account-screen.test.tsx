import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { Alert, type AlertButton } from "react-native";

import AccountScreen from "../../../components/account/account-screen";
import { useSession } from "../../../hooks/use-session";
import { removePhone, signOut } from "../../../lib/account";
import { ApiError, apiFetch } from "../../../lib/api";
import { chooseLook } from "../../../lib/appearance";
import { forgetDevice } from "../../../lib/auth";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("../../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../../lib/api")>("../../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../../lib/account");
jest.mock("../../../lib/auth");
jest.mock("../../../lib/appearance", () => ({
  ...jest.requireActual<typeof import("../../../lib/appearance")>("../../../lib/appearance"),
  savedLook: jest.fn(() => Promise.resolve("auto")),
  chooseLook: jest.fn(() => Promise.resolve()),
}));
// The switch as the platform draws it: React Native's, also where iOS uses SwiftUI's.
jest.mock("../../../lib/components/Toggle", () => {
  const { Switch } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Toggle: ({ label, value, disabled, onChange }: { label: string; value: boolean; disabled?: boolean; onChange: (value: boolean) => void }) => (
      <Switch accessibilityLabel={label} value={value} disabled={disabled ?? false} onValueChange={onChange} />
    ),
  };
});
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../../lib/arrival", () => ({ arrivalOn: jest.fn(() => Promise.resolve(false)), turnArrival: jest.fn() }));

const alert = jest.spyOn(Alert, "alert");
const session = { slug: "acme", name: "María López", token: "s-1" };

async function renderAccount() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <AccountScreen />
    </QueryClientProvider>,
  );
}

function pressAlertButton(text: string) {
  const buttons: AlertButton[] = alert.mock.calls[0]?.[2] ?? [];
  buttons.find((button) => button.text === text)?.onPress?.();
}

beforeEach(() => {
  jest.clearAllMocks();
  alert.mockImplementation(() => undefined);
  jest.mocked(apiFetch).mockResolvedValue({
    now: "2026-12-07T15:00:00Z",
    company: { slug: "acme", name: "Constructora Acme" },
    person: { firstName: "María", fullName: "María López" },
    day: null,
    sections: [],
  });
  jest.mocked(signOut).mockResolvedValue(undefined);
  jest.mocked(removePhone).mockResolvedValue(undefined);
  jest.mocked(forgetDevice).mockResolvedValue(undefined);
  useSession.setState({ session });
});

describe("Cuenta", () => {
  it("opens Mis avisos and Mis firmas", async () => {
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Mis avisos" }));
    expect(router.push).toHaveBeenCalledWith("/notices");
    expect(screen.getByText("También por WhatsApp")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Mis firmas" }));
    expect(router.push).toHaveBeenCalledWith("/signatures");
    expect(screen.getByText("Actas, marcas y correcciones")).toBeTruthy();
  });

  it("lets the person choose the appearance: as the phone, light or dark", async () => {
    await renderAccount();

    const row = await screen.findByRole("button", { name: "Apariencia: Automática" });
    await fireEvent.press(row);
    expect(alert).toHaveBeenCalledWith("Apariencia", undefined, expect.arrayContaining([
      expect.objectContaining({ text: "Automática" }), expect.objectContaining({ text: "Clara" }), expect.objectContaining({ text: "Oscura" }),
    ]));
    pressAlertButton("Oscura");

    expect(chooseLook).toHaveBeenCalledWith("dark");
    expect(await screen.findByRole("button", { name: "Apariencia: Oscura" })).toBeTruthy();
  });

  it("shows who is signed in and at which company", async () => {
    await renderAccount();

    expect(await screen.findByText("María López")).toBeTruthy();
    // Above the title, as every tab, and under the person's name.
    expect(screen.getAllByText("Constructora Acme")).toHaveLength(2);
    expect(screen.getByText("ML")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cuenta" })).toBeNull();
  });

  it("names the person's center beside the company", async () => {
    jest.mocked(apiFetch).mockResolvedValue({
      now: "2026-12-07T15:00:00Z",
      company: { slug: "acme", name: "Constructora Acme" },
      person: { firstName: "María", fullName: "María López" },
      day: { center: "Obra Norte", timezone: "America/Mexico_City", schedule: null, marks: [], next: ["start"] },
      sections: [],
    });
    await renderAccount();

    expect(await screen.findByText("Constructora Acme · Obra Norte")).toBeTruthy();
  });

  it("says what removing the phone costs, and which version this is", async () => {
    await renderAccount();

    expect(await screen.findByText("Necesitará otra invitación")).toBeTruthy();
    expect(screen.getByText(/^Versión /)).toBeTruthy();
  });

  it("offers the reminder on arrival, off until the person turns it on", async () => {
    await renderAccount();

    expect(await screen.findByRole("switch", { name: "Recordarme marcar al llegar", checked: false })).toBeTruthy();
  });

  it("signs out keeping the phone's key", async () => {
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Salir" }));

    await waitFor(() => {
      expect(useSession.getState().session).toBeNull();
    });
    expect(signOut).toHaveBeenCalledWith(session);
    expect(forgetDevice).not.toHaveBeenCalled();
  });

  it("asks before removing the phone, and does nothing if the person keeps it", async () => {
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Quitar este teléfono" }));
    expect(alert).toHaveBeenCalledWith(
      "¿Quitar este teléfono?",
      "Ya no podrá marcar ni firmar con él. Para volver a usarlo necesitará una invitación nueva de Recursos Humanos.",
      expect.any(Array),
    );
    pressAlertButton("Cancelar");

    expect(removePhone).not.toHaveBeenCalled();
    expect(useSession.getState().session).toEqual(session);
  });

  it("removes the phone: the key is revoked, forgotten here, and the session ends", async () => {
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Quitar este teléfono" }));
    pressAlertButton("Quitar");

    await waitFor(() => {
      expect(useSession.getState().session).toBeNull();
    });
    expect(removePhone).toHaveBeenCalledWith(session, expect.any(Function));
    expect(forgetDevice).toHaveBeenCalled();
  });

  it("keeps everything and says why when the phone could not be removed", async () => {
    jest.mocked(removePhone).mockRejectedValue(new ApiError("network_error", 0));
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Quitar este teléfono" }));
    pressAlertButton("Quitar");

    expect(await screen.findByText("Revise su conexión e intente de nuevo.")).toBeTruthy();
    expect(forgetDevice).not.toHaveBeenCalled();
    expect(useSession.getState().session).toEqual(session);
  });
});
