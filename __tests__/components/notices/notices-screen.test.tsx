import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import NoticesScreen from "../../../components/notices/notices-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { fetchNotices, saveNotices, type Notices } from "../../../lib/notices";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn() } }));
jest.mock("../../../lib/notices", () => ({
  ...jest.requireActual<typeof import("../../../lib/notices")>("../../../lib/notices"),
  fetchNotices: jest.fn(),
  saveNotices: jest.fn(),
}));
jest.mock("../../../lib/components/Toggle", () => {
  const { Switch } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    Toggle: ({ label, value, disabled, onChange }: { label: string; value: boolean; disabled?: boolean; onChange: (value: boolean) => void }) => (
      <Switch accessibilityLabel={label} value={value} disabled={disabled ?? false} onValueChange={onChange} />
    ),
  };
});

const SESSION = { slug: "alba", name: "Ximena", token: "s-1" };

const NOTICES: Notices = {
  mobileEnding: "4321",
  topics: [
    { topic: "attendance", label: "Asistencia", muted: false, canMute: true },
    { topic: "leave", label: "Vacaciones", muted: true, canMute: true },
    { topic: "documents", label: "Documentos", muted: false, canMute: false },
  ],
};

async function renderNotices() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <NoticesScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: SESSION });
  jest.mocked(fetchNotices).mockResolvedValue(NOTICES);
});

describe("Mis avisos", () => {
  it("lets the person choose which notices also arrive by WhatsApp, and shows the ones that always arrive", async () => {
    await renderNotices();

    expect(await screen.findByText("Elija qué avisos le llegan también por WhatsApp, al celular que termina en 4321.")).toBeTruthy();
    expect(screen.getByText("Por WhatsApp")).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Asistencia" }).props.value).toBe(true);
    expect(screen.getByRole("switch", { name: "Vacaciones" }).props.value).toBe(false);
    expect(screen.getByText("Le llegan siempre")).toBeTruthy();
    expect(screen.getByText("Documentos")).toBeTruthy();
    expect(screen.getByText("Piden acuse con plazo legal.")).toBeTruthy();
    expect(screen.queryByRole("switch", { name: "Documentos" })).toBeNull();
    expect(screen.getByText("El correo siempre avisa. Los de «Le llegan siempre» su empresa los manda también por WhatsApp.")).toBeTruthy();
  });

  it("saves each change when the switch is touched", async () => {
    jest.mocked(saveNotices).mockResolvedValue({ ...NOTICES, topics: NOTICES.topics.map((topic) => ({ ...topic, muted: topic.topic !== "documents" })) });
    await renderNotices();

    await fireEvent(await screen.findByRole("switch", { name: "Asistencia" }), "valueChange", false);

    expect(saveNotices).toHaveBeenCalledWith(SESSION, ["attendance", "leave"], expect.any(Function));
    await waitFor(() => {
      expect(screen.getByRole("switch", { name: "Asistencia" }).props.value).toBe(false);
    });
  });

  it("puts the switch back and says why when it could not save", async () => {
    jest.mocked(saveNotices).mockRejectedValue(new ApiError("network_error", 0));
    await renderNotices();

    await fireEvent(await screen.findByRole("switch", { name: "Vacaciones" }), "valueChange", true);

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Vacaciones" }).props.value).toBe(false);
  });

  it("says the notices arrive by email to a person without a mobile", async () => {
    jest.mocked(fetchNotices).mockResolvedValue({ ...NOTICES, mobileEnding: null });
    await renderNotices();

    expect(await screen.findByText("Para elegir avisos por WhatsApp, Recursos Humanos necesita registrar su celular. Mientras, todos le llegan por correo.")).toBeTruthy();
    // What could be chosen shows, closed, so the person knows what registering the mobile gives.
    expect(screen.getByRole("switch", { name: "Asistencia" })).toBeDisabled();
    expect(screen.getByText("Documentos")).toBeTruthy();
  });

  it("points at no list below when there is none (the server sends no topics without a mobile)", async () => {
    jest.mocked(fetchNotices).mockResolvedValue({ mobileEnding: null, topics: [] });
    await renderNotices();

    expect(await screen.findByText(/Para elegir avisos por WhatsApp/)).toBeTruthy();
    expect(screen.queryByText(/Le llegan siempre/)).toBeNull();
    expect(screen.queryByText(/abajo/)).toBeNull();
  });
});
