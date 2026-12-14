import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { Platform } from "react-native";

import AccountScreen from "../../../components/account/account-screen";
import { expenseQueueFor } from "../../../hooks/use-expense-queue";
import { expenseCopies } from "../../../hooks/use-expenses";
import { useSession } from "../../../hooks/use-session";
import { removePhone, signOut } from "../../../lib/account";
import { ApiError, apiFetch } from "../../../lib/api";
import { chooseLook } from "../../../lib/appearance";
import { forgetDevice, readDevice } from "../../../lib/auth";
import { runningUpdate } from "../../../lib/fresh-update";
import { EXPENSES } from "../../support/expenses";
import { memoryFiles } from "../../support/memory-files";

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
const mockFiles = memoryFiles();
jest.mock("../../../lib/expenses-offline/files", () => ({ deviceFiles: () => mockFiles }));
jest.mock("../../../lib/fresh-update", () => ({ runningUpdate: jest.fn(() => ""), currentLaunch: jest.fn(() => ({ enabled: false, embedded: true, createdAt: null })) }));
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
// The native menu of Apariencia, as plain buttons: its items are what is tested here.
jest.mock("@expo/ui/swift-ui", () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Host: View,
    Menu: ({ label, children }: { label: string; children: React.ReactNode }) => (
      <View accessibilityLabel={`Menú: ${label}`}>{children}</View>
    ),
    Button: ({ label, onPress, systemImage }: { label: string; onPress: () => void; systemImage?: string }) => (
      <Pressable accessibilityRole="menuitem" accessibilityState={{ checked: systemImage === "checkmark" }} onPress={onPress}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../../lib/arrival", () => ({ arrivalOn: jest.fn(() => Promise.resolve(false)), turnArrival: jest.fn() }));

const session = { slug: "acme", name: "María López", token: "s-1" };

async function renderAccount() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <AccountScreen />
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockFiles.paths.clear();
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
  jest.mocked(readDevice).mockResolvedValue({ slug: "acme", deviceKeyId: "k-1", publicKey: "pk", privateKey: "", hardware: true });
  useSession.setState({ session });
});

afterEach(() => {
  jest.restoreAllMocks();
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

  it("shows no Mis gastos where the company has no Gastos", async () => {
    await renderAccount();

    expect(await screen.findByRole("button", { name: "Mis avisos" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mis gastos" })).toBeNull();
  });

  it("opens Mis gastos where the company has Gastos, with the app's own label", async () => {
    jest.mocked(apiFetch).mockResolvedValue({
      now: "2026-12-07T15:00:00Z",
      company: { slug: "acme", name: "Constructora Acme" },
      person: { firstName: "María", fullName: "María López" },
      day: null,
      // The server names it for a manager by the team's requests: the app says what the page is.
      sections: [{ key: "expenses", label: "Gastos de mi equipo", description: "Solicitudes de su equipo", pending: 2 }],
    });
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Mis gastos" }));
    expect(router.push).toHaveBeenCalledWith("/expenses");
    expect(screen.getByText("Reembolsos y sus comprobantes")).toBeTruthy();
    expect(screen.queryByText("Gastos de mi equipo")).toBeNull();
  });

  it("lets the person choose the appearance on iPhone in the system's menu", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await renderAccount();

    expect(await screen.findByLabelText("Menú: Automática")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Automática" }).props.accessibilityState).toEqual({ checked: true });
    await fireEvent.press(screen.getByRole("menuitem", { name: "Oscura" }));

    expect(chooseLook).toHaveBeenCalledWith("dark");
    expect(await screen.findByLabelText("Menú: Oscura")).toBeTruthy();
  });

  it("lets the person choose the appearance on Android in a dialog, kept only on «Aceptar»", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Apariencia: Automática" }));
    expect(screen.getByRole("radio", { name: "Automática (como el teléfono)" })).toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "Oscura" }));
    expect(chooseLook).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Aceptar" }));

    expect(chooseLook).toHaveBeenCalledWith("dark");
    expect(await screen.findByRole("button", { name: "Apariencia: Oscura" })).toBeTruthy();
  });

  it("opens on the person's badge: the company, the initials, the name and where the key lives", async () => {
    await renderAccount();

    expect(await screen.findByText("María López")).toBeTruthy();
    expect(screen.getByLabelText("Su gafete")).toBeTruthy();
    // On the band, and as the place where the day names no center.
    expect(screen.getAllByText("Constructora Acme")).toHaveLength(2);
    expect(screen.getByText("ML")).toBeTruthy();
    expect(await screen.findByText("Llave en el chip seguro de este teléfono")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Cuenta" })).toBeTruthy();
  });

  it("says when the key is kept in the phone's storage instead", async () => {
    jest.mocked(readDevice).mockResolvedValue({ slug: "acme", deviceKeyId: "k-1", publicKey: "pk", privateKey: "x" });
    await renderAccount();

    expect(await screen.findByText("Llave guardada en este teléfono")).toBeTruthy();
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

    expect(await screen.findByText("Obra Norte")).toBeTruthy();
  });

  it("says what removing the phone costs, and which version this is", async () => {
    await renderAccount();

    expect(await screen.findByText("Necesitará otra invitación")).toBeTruthy();
    expect(screen.getByText(/^Versión /)).toBeTruthy();
  });

  it("says when the update over the air it runs was published, under the version", async () => {
    jest.mocked(runningUpdate).mockReturnValue("actualizada el 10 dic, 17:05");
    await renderAccount();

    expect(await screen.findByText(/^Versión .* · actualizada el 10 dic, 17:05$/)).toBeTruthy();
  });

  it("offers the reminder on arrival, off until the person turns it on", async () => {
    await renderAccount();

    expect(await screen.findByRole("switch", { name: "Recordarme marcar al llegar", checked: false })).toBeTruthy();
  });

  it("asks before signing out, and stays if the person cancels", async () => {
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Salir" }));
    expect(screen.getByRole("header", { name: "¿Salir de Humetría?" })).toBeTruthy();
    expect(screen.getByText(/^Su llave se queda en este teléfono: para volver a entrar, /)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));

    expect(signOut).not.toHaveBeenCalled();
    expect(screen.queryByRole("header", { name: "¿Salir de Humetría?" })).toBeNull();
  });

  it("signs out keeping the phone's key", async () => {
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Salir" }));
    const [, confirm] = screen.getAllByRole("button", { name: "Salir" });
    if (confirm === undefined) throw new Error("No confirmation");
    await fireEvent.press(confirm);

    await waitFor(() => {
      expect(useSession.getState().session).toBeNull();
    });
    expect(signOut).toHaveBeenCalledWith(session);
    expect(forgetDevice).not.toHaveBeenCalled();
  });

  it("asks before removing the phone, and does nothing if the person keeps it", async () => {
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Quitar este teléfono" }));
    expect(screen.getByRole("header", { name: "¿Quitar este teléfono?" })).toBeTruthy();
    expect(screen.getByText("Se borra su llave de este teléfono y no podrá entrar ni marcar aquí. Para volver, Recursos Humanos le dará otra invitación.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));

    expect(removePhone).not.toHaveBeenCalled();
    expect(useSession.getState().session).toEqual(session);
  });

  it("removes the phone: the key is revoked, forgotten here, and the session ends", async () => {
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Quitar este teléfono" }));
    await fireEvent.press(screen.getByRole("button", { name: "Quitar" }));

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
    await fireEvent.press(screen.getByRole("button", { name: "Quitar" }));

    expect(await screen.findByText("Revise su conexión e intente de nuevo.")).toBeTruthy();
    expect(forgetDevice).not.toHaveBeenCalled();
    expect(useSession.getState().session).toEqual(session);
  });

});

const HOME_WITH_EXPENSES = {
  company: { name: "Constructora Acme", initials: "CA", logo: null, logoDark: null, colors: null },
  person: { firstName: "María", fullName: "María López" },
  sections: [{ key: "expenses", label: "Mis gastos", description: "Sus anticipos y lo que ha pedido", pending: 0 }],
};

async function waiting(count: number) {
  for (let index = 0; index < count; index += 1) {
    await expenseQueueFor("acme").capture({
      id: `0a000000-0000-4000-8000-00000000000${String(index)}`,
      owner: "k-1",
      now: 1_797_000_000_000 + index,
      target: { kind: "pending" },
      fields: { amount: "350", categoryId: "c-food", spentOn: "2026-12-11", description: "", overrunReason: "" },
      invoice: null,
      receipt: { uri: `file:///cache/${String(index)}.jpg`, name: "ticket.jpg", kind: "photo" },
    });
  }
}

describe("Cuenta and «Por subir»", () => {
  it("keeps a copy of what it shows of the start, for no signal", async () => {
    await renderAccount();
    await screen.findByRole("button", { name: "Mis avisos" });

    await waitFor(async () => {
      expect(await expenseCopies("acme").readHome("k-1")).toMatchObject({ person: { fullName: "María López" }, sections: [] });
    });
  });

  it("opens with no signal from that copy, «Mis gastos» still there", async () => {
    await expenseCopies("acme").saveHome("k-1", HOME_WITH_EXPENSES);
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("network_error", 0));

    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Mis gastos" }));
    expect(router.push).toHaveBeenCalledWith("/expenses");
    expect(screen.getByText("María López")).toBeTruthy();
  });

  it("says how many expenses have not gone up before removing the phone, and drops them with the copies once removed", async () => {
    await waiting(3);
    await expenseCopies("acme").saveIndex("k-1", EXPENSES);
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Quitar este teléfono" }));
    expect(await screen.findByText(/Tiene 3 gastos sin subir; se borrarán\./)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Quitar" }));

    await waitFor(() => {
      expect(useSession.getState().session).toBeNull();
    });
    expect(await expenseQueueFor("acme").count("k-1")).toBe(0);
    expect(mockFiles.paths.size).toBe(0);
    expect(await expenseCopies("acme").readIndex("k-1")).toBeNull();
    expect(await expenseCopies("acme").readHome("k-1")).toBeNull();
    expect(forgetDevice).toHaveBeenCalled();
  });

  it("says one in the singular", async () => {
    await waiting(1);
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Quitar este teléfono" }));

    expect(await screen.findByText(/Tiene 1 gasto sin subir; se borrará\./)).toBeTruthy();
  });

  it("keeps them when the phone could not be removed", async () => {
    jest.mocked(removePhone).mockRejectedValue(new ApiError("network_error", 0));
    await waiting(2);
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Quitar este teléfono" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Quitar" }));

    expect(await screen.findByText("Revise su conexión e intente de nuevo.")).toBeTruthy();
    expect(await expenseQueueFor("acme").count("k-1")).toBe(2);
  });

  it("keeps them on «Salir»", async () => {
    await waiting(2);
    await renderAccount();

    await fireEvent.press(await screen.findByRole("button", { name: "Salir" }));
    const [, confirm] = screen.getAllByRole("button", { name: "Salir" });
    if (confirm === undefined) throw new Error("No confirmation");
    await fireEvent.press(confirm);

    await waitFor(() => {
      expect(useSession.getState().session).toBeNull();
    });
    expect(await expenseQueueFor("acme").count("k-1")).toBe(2);
  });
});
