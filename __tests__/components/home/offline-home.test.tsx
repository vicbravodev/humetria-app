import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Alert, type AlertButton } from "react-native";

import HomeScreen from "../../../components/home/home-screen";
import { discardMark, useOffline } from "../../../hooks/use-offline";
import { useSession } from "../../../hooks/use-session";
import { ApiError, apiFetch } from "../../../lib/api";
import { QUEUE_SCHEMA, type QueuedMark } from "../../../lib/offline/queue";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useFocusEffect: jest.fn() }));
jest.mock("../../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../../lib/api")>("../../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../../hooks/use-offline", () => ({
  ...jest.requireActual<typeof import("../../../hooks/use-offline")>("../../../hooks/use-offline"),
  discardMark: jest.fn(() => Promise.resolve()),
}));

function mark(seq: number, state: QueuedMark["state"], reason: string | null = null): QueuedMark {
  return {
    schema: QUEUE_SCHEMA,
    seq,
    employeeId: "e-1",
    createdAt: Date.parse("2026-12-07T15:02:00Z"),
    item: { seq, type: "start", ticket: "v1.t.mac", center_id: "c", declared_at: 1, agreement_version: 4, signer: "app_key", device_key_id: "k", signature: "s" },
    state,
    reason,
  };
}

const HOME = {
  now: "2026-12-07T18:12:00Z",
  company: { slug: "alba", name: "Alba del Bajío", initials: "AB", logo: null, logoDark: null, colors: null },
  person: { firstName: "Ximena", fullName: "Ximena Chávez" },
  day: null,
  sections: [],
};

const alertSpy = jest.spyOn(Alert, "alert");

async function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <HomeScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  alertSpy.mockImplementation(() => undefined);
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" }, verifiedAt: null });
  useOffline.setState({ slug: "alba", marks: [], context: null, tickets: 5 });
  jest.mocked(apiFetch).mockResolvedValue(HOME);
});

describe("Inicio and the marks without a connection", () => {
  it("says on the band that marks wait to be sent, and keeps them out of the list of refused ones", async () => {
    useOffline.setState({ marks: [mark(1, "queued"), mark(4, "queued")] });
    await renderHome();

    expect(await screen.findByText(/Sus 2 marcas quedaron guardadas y firmadas en el teléfono; se envían solas al volver la red\./)).toBeTruthy();
    expect(screen.queryByText("Marcas no aceptadas")).toBeNull();
  });

  it("says why a mark was not accepted and lets the person set it aside", async () => {
    useOffline.setState({ marks: [mark(2, "kept", "wrong_center")] });
    await renderHome();

    expect(await screen.findByText("No aceptada: el centro no es el suyo. Puede pedir una corrección.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Entendido" }));

    expect(discardMark).toHaveBeenCalledWith("alba", 2);
  });

  it("asks first when RH has no record of the mark, since it would be lost", async () => {
    useOffline.setState({ marks: [mark(3, "kept", "signature_invalid")] });
    await renderHome();
    await fireEvent.press(await screen.findByRole("button", { name: "Entendido" }));

    expect(discardMark).not.toHaveBeenCalled();
    const buttons: AlertButton[] = alertSpy.mock.calls.at(-1)?.[2] ?? [];
    buttons.find((button) => button.text === "Quitar")?.onPress?.();
    expect(discardMark).toHaveBeenCalledWith("alba", 3);
  });

  it("offers to mark without a connection when Inicio cannot load", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("network_error", 0));
    await renderHome();

    expect(await screen.findByText("Sin conexión", {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText("Puede marcar: la marca se guarda en el teléfono y se envía sola al volver la conexión.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Marcar salida" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/mark-offline", params: { type: "end" } });
  });

  it("warns when few permissions to mark without internet are left", async () => {
    useOffline.setState({ tickets: 2, context: { tenantId: "t", employeeId: "e-1", centerId: "c", agreementVersion: 4, rpId: "x", offline: true, qrTypes: [], remote: false } });
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("network_error", 0));
    await renderHome();

    expect(await screen.findByText("Pocos permisos para marcar sin internet: abra la app con internet para recibir más.", {}, { timeout: 5000 })).toBeTruthy();
  });
});
